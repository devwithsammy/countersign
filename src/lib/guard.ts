import type { ConsentInfo, PeerNetwork, PeerSession, RuntimeEngine, RunContext, TraceEvent } from "./engine.ts";
import { hostOf, isObject, ReadError, readFiles, splitAddress } from "./read.ts";
import { classify, refsOf, review as reviewFiles, toolsOf } from "./review.ts";
import { changesSince, narrow, remember, sign } from "./terms.ts";
import type { Changes, Contact, Detail, Files, Json, Receipt, Remembered, Review, Terms } from "./types.ts";

/** What the visitor decided on the sheet. */
export interface Decision { review: Review; message: string; withheld: Detail[]; struck: Set<string> }

/** A partner call that waits for the visitor. Nothing has been contacted when it starts. */
export interface PartnerAsk {
  address: string;
  host: string;
  message: string;
  /** Names of the private fields the calling site would send along with the message. */
  privateFields: string[];
  /** True when the visitor already agreed to have these public files read. */
  mayRead: boolean;
  /** Read the partner's public files. Pass each origin the visitor agreed to. */
  read(allowed: ReadonlySet<string>): Promise<{ review: Review; changes: Changes | null }>;
  /** The lines the visitor struck last time, by id. */
  lastStruck(): string[];
}
/** One call to a tool server, with exactly what would be sent. */
export interface CallAsk { host: string; phase: "discover" | "call"; text: string; onBehalfOf: string }

export interface Ask {
  partner(ask: PartnerAsk): Promise<Decision | null>;
  call(ask: CallAsk): Promise<boolean>;
}
export interface Store { get(key: string): string | null; set(key: string, value: string): void }

export interface Options {
  ask: Ask;
  onReceipt?: (receipt: Receipt) => void;
  /** Origins the page itself uses, such as its own API. They stay reachable while a partner runs. */
  ownOrigins?: string[];
  store?: Store;
  /** For tests. The page's address and its fetch are used by default. */
  pageUrl?: string;
  scope?: { fetch: typeof fetch };
}
export interface Guard {
  /** The visitor asked for this network's terms, so its public files may be read without asking again. */
  allowReading(address: string): void;
  /** Read a network's terms outside a run. */
  read(address: string, allowed: ReadonlySet<string>): Promise<{ review: Review; changes: Changes | null }>;
  detach(): void;
}

interface Run { terms: Terms; files: Files; contacts: Contact[]; used: Map<string, number>; names: Map<string, string>; modelCalls: number; allowed: Set<string> }

const SOURCE = Symbol("the network that asks");
const PREFIX = "countersign:signed:";
const safeName = (s: string): string => s.replace(/[^A-Za-z0-9_]/g, "_").replace(/^_+/, "").slice(0, 60) || "tool";

export const browserStore: Store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode, or full: nothing is remembered */ } },
};

/**
 * Put Countersign between a page's agents and every partner they call.
 *
 * It takes over the runtime's consent question, hands the runtime a copy of the partner's
 * files without the struck lines, and stops any request to a site that was not agreed.
 */
export function attach(engine: RuntimeEngine, options: Options): Guard {
  const scope = options.scope ?? globalThis;
  const store = options.store ?? browserStore;
  const pageUrl = options.pageUrl ?? location.href;
  const pageOrigin = new URL(pageUrl).origin;
  const own = new Set([pageOrigin, ...(options.ownOrigins ?? [])]);
  const realFetch = scope.fetch.bind(scope);
  const original = { fetch: scope.fetch, makeCtx: engine._makeCtx, resolveRemote: engine.resolveRemote, onConsent: engine.onConsent };

  const signed = new Map<string, Run>(); // by network address: signed, not finished
  const running = new Set<Run>();
  const mayRead = new Set<string>();
  const readCache = new Map<string, Files>(); // by digest: what the visitor saw is what runs
  let serving: Map<string, string> | null = null;

  const log = (run: Run, origin: string, what: string, outcome: Contact["outcome"]): void => {
    const last = run.contacts.find((c) => c.origin === origin && c.what === what && c.outcome === outcome);
    if (last) last.count += 1;
    else run.contacts.push({ at: new Date().toISOString(), origin, what, outcome, count: 1 });
  };

  const lastTime = (address: string): Remembered | null => {
    try {
      const value: unknown = JSON.parse(store.get(PREFIX + address) ?? "null");
      return isObject(value) && Array.isArray(value.items) && Array.isArray(value.struck) ? (value as unknown as Remembered) : null;
    } catch { return null; }
  };

  const read: Guard["read"] = async (address, allowed) => {
    const files = await readFiles(address, { fetch: realFetch, allowed });
    readCache.set(files.digest, files);
    const review = reviewFiles(files, pageUrl);
    const last = lastTime(files.url);
    return { review, changes: last ? changesSince(review, last) : null };
  };

  // --- Every request the page makes passes here -------------------------------------
  const guardedFetch: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), pageUrl);
    const copy = serving?.get(url.href);
    if (copy !== undefined) return new Response(copy, { status: 200, headers: { "Content-Type": "application/json" } });
    if (!running.size) return realFetch(input, init);
    const router = engine.userRouter?.baseUrl ? new URL(engine.userRouter.baseUrl, pageUrl).origin : "";
    if (own.has(url.origin) || url.origin === router) return realFetch(input, init);
    const run = [...running].reverse().find((r) => r.allowed.has(url.origin));
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const what = `${method} ${url.pathname}`;
    if (!run) {
      for (const r of running) log(r, url.origin, what, "refused");
      throw new TypeError(`Countersign refused a request to ${url.host}: it is not in the terms you signed.`);
    }
    try {
      // A redirect would carry the request to a site nobody agreed to, so it stops here.
      const response = await realFetch(input, { ...init, redirect: "manual", referrerPolicy: "no-referrer", credentials: "omit" });
      if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
        throw new TypeError(`${url.host} tried to redirect to another address.`);
      }
      log(run, url.origin, what, "sent");
      return response;
    } catch (error) {
      log(run, url.origin, what, "failed");
      throw error;
    }
  };
  scope.fetch = guardedFetch;

  // --- The consent question ----------------------------------------------------------
  engine._makeCtx = function (args: Json): RunContext {
    const ctx = original.makeCtx.call(engine, args);
    const ask = ctx.requestConsent;
    ctx.requestConsent = (info) => ask({ ...info, [SOURCE]: ctx } as ConsentInfo);
    return ctx;
  };

  const decide = async (info: ConsentInfo): Promise<string> => {
    const source = (info as unknown as Record<symbol, RunContext | undefined>)[SOURCE];
    if (info.kind === "mcp") {
      const run = source && !source.isTop ? [...running].find((r) => r.files.base === source.baseOrigin) : undefined;
      if (source && !source.isTop) {
        const listed = run?.terms.agreed.some((i) => i.kind === "mcp" && hostOf(i.origin) === info.peerOrigin);
        if (!listed) return "decline";
        if (info.phase === "discover") return "allow"; // that line on the sheet was this question
      }
      const yes = await options.ask.call({
        host: info.peerOrigin, phase: info.phase ?? "call", text: info.phase === "discover" ? "" : info.requestText,
        onBehalfOf: run?.terms.brand ?? "",
      });
      return yes ? "allow" : "decline";
    }
    const address = source ? addressOf(source.network, info) : null;
    if (!address) {
      console.error("Countersign could not tell which network is being called, so it declined.", info.peerOrigin);
      return "decline";
    }
    const target = splitAddress(address);
    const decision = await options.ask.partner({
      address: target.url, host: hostOf(target.origin), message: info.requestText,
      privateFields: fieldsSent(source as RunContext, address), mayRead: mayRead.has(target.url),
      read: (allowed) => read(target.url, allowed), lastStruck: () => lastTime(target.url)?.struck.map(String) ?? [],
    });
    if (!decision) return "decline";
    if (decision.review.verdict === "stop") return "decline";
    const files = readCache.get(decision.review.digest);
    if (!files || files.url !== target.url) return "decline";
    const terms = sign(decision.review, decision);
    store.set(PREFIX + files.url, JSON.stringify(remember(decision.review, terms)));
    signed.set(files.url, {
      terms, files, contacts: [{ at: terms.signedAt, origin: files.origin, what: "Read its public files", outcome: "sent", count: 1 }],
      used: new Map(), names: namesIn(files, pageUrl), modelCalls: 0,
      allowed: new Set([files.origin, ...terms.agreed.map((i) => i.origin)].filter(Boolean)),
    });
    return "allow";
  };
  // The page's own start-up code may set a card of its own after this. Ours stays.
  Object.defineProperty(engine, "onConsent", { configurable: true, enumerable: true, get: () => decide, set: () => {} });

  // --- Loading and running the partner ------------------------------------------------
  engine.resolveRemote = async function (ref, chain, span, manifest, base): Promise<PeerSession> {
    const sourceBase = base ?? engine.top?.base ?? pageOrigin;
    const target = new URL(ref, `${sourceBase}/`);
    const key = splitAddress(target.href).url;
    const run = signed.get(key);
    if (!run) {
      // The page's own networks, and a signed partner's other networks, need no new sheet.
      const known = own.has(target.origin) || [...running].some((r) => r.files.origin === target.origin);
      if (!known) throw new Error(`Nothing was signed for ${target.host}, so it was not contacted.`);
      return original.resolveRemote.call(engine, ref, chain, span, manifest, base);
    }
    signed.delete(key);
    const copy = narrow(run.files, run.terms, pageUrl);
    // Load again from the signed copy, never from a session with other terms.
    engine.registry.cache.delete(`${run.files.base}::${run.files.name}`);
    let session: PeerSession;
    try {
      serving = new Map([
        [new URL(run.files.manifestUrl).href, JSON.stringify(copy.manifest)],
        [new URL(run.files.networkUrl).href, JSON.stringify(copy.network)],
        [new URL(run.files.linksUrl).href, JSON.stringify(copy.links)],
      ]);
      if (copy.manifest.actions) log(run, run.files.origin, "Opened its functions page in a hidden frame", "sent");
      session = await original.resolveRemote.call(engine, ref, chain, span, manifest, base);
    } catch (error) {
      finish(run, "failed", "", error);
      throw error;
    } finally {
      serving = null;
      engine.registry.cache.delete(`${run.files.base}::${run.files.name}`);
    }
    return { invoke: (request, opts) => invoke(run, session, request, opts) };
  };

  async function invoke(run: Run, session: PeerSession, request: Parameters<PeerSession["invoke"]>[0], opts: Json): ReturnType<PeerSession["invoke"]> {
    const listen = (event: Event): void => count(run, (event as CustomEvent<TraceEvent>).detail);
    engine.trace.addEventListener("event", listen);
    running.add(run);
    try {
      // The words the visitor blacked out are not in this text at all.
      const reply = await session.invoke({ ...request, user_message: { ...request.user_message, text: run.terms.message } }, opts);
      const text = isObject(reply.result) ? String(reply.result.text ?? "") : String(reply.result ?? "");
      finish(run, "answered", text);
      return reply;
    } catch (error) {
      finish(run, "failed", "", error);
      throw error;
    } finally {
      running.delete(run);
      engine.trace.removeEventListener("event", listen);
    }
  }

  function count(run: Run, event: TraceEvent): void {
    if (event.phase !== "start" || event.origin !== undefined && event.origin !== hostOf(run.files.base)) return;
    if (event.kind === "model_call") run.modelCalls += 1;
    const id = event.kind === "tool" ? run.names.get(event.tool ?? "")
      : event.kind === "mcp_call" && event.method === "tools/call" ? `mcp:${event.url}` : undefined;
    if (id) run.used.set(id, (run.used.get(id) ?? 0) + 1);
  }

  function finish(run: Run, outcome: Receipt["outcome"], answer: string, error?: unknown): void {
    const { terms } = run;
    const line = (agreed: boolean) => (i: Terms["agreed"][number]) => ({ itemId: i.id, label: i.label, origin: i.origin, agreed, used: run.used.get(i.id) ?? 0 });
    options.onReceipt?.({
      terms, finishedAt: new Date().toISOString(), outcome, answer: answer.slice(0, 4000),
      ...(error ? { error: String((error as Error)?.message ?? error).slice(0, 400) } : {}),
      lines: [...terms.agreed.map(line(true)), ...terms.struck.map(line(false))],
      contacts: run.contacts,
      kept: run.contacts.every((c) => c.outcome === "refused" || run.allowed.has(c.origin)) && terms.struck.every((i) => !run.used.has(i.id)),
      modelCalls: run.modelCalls, router: engine.userRouter ? hostOf(engine.userRouter.baseUrl) : "",
    });
  }

  return {
    allowReading: (address) => { mayRead.add(splitAddress(address).url); },
    read,
    detach() {
      if (scope.fetch === guardedFetch) scope.fetch = original.fetch;
      engine._makeCtx = original.makeCtx;
      engine.resolveRemote = original.resolveRemote;
      Object.defineProperty(engine, "onConsent", { configurable: true, enumerable: true, writable: true, value: original.onConsent });
    },
  };
}

/** The runtime's question names only a host. Find the full network address it means. */
function addressOf(network: PeerNetwork, info: ConsentInfo): string | null {
  const found = new Set<string>();
  for (const tool of Array.isArray(network.config.tools) ? network.config.tools.filter(isObject) : []) {
    for (const ref of refsOf(tool)) {
      if (typeof ref !== "string") continue;
      const kind = network.classifyTool(ref).kind;
      const url = kind === "remote" ? ref : kind === "link" ? network.getLink(ref) : null;
      if (!url || hostOf(url) !== info.peerOrigin) continue;
      const label = kind === "link" ? ref : network.linkLabels?.[ref] || safeName(new URL(url).pathname.replace(/^\//, ""));
      if (label === info.peerLabel) found.add(url);
    }
  }
  return found.size === 1 ? [...found][0]! : null;
}

function fieldsSent(source: RunContext, address: string): string[] {
  const names = new Set<string>();
  for (const tool of Array.isArray(source.network.config.tools) ? source.network.config.tools.filter(isObject) : []) {
    if (!refsOf(tool).some((r) => r === address || (typeof r === "string" && source.network.getLink(r) === address))) continue;
    const allow = isObject(tool.allow) ? tool.allow : {};
    const rule = isObject(allow.to_downstream) && "sly_data" in allow.to_downstream ? allow.to_downstream.sly_data : allow.sly_data;
    const keys = rule === true ? Object.keys(source.slyData ?? {}) : Array.isArray(rule) ? rule.map(String) : isObject(rule) ? Object.keys(rule).filter((k) => rule[k]) : [];
    for (const k of keys) if (source.slyData?.[k] != null) names.add(k);
  }
  return [...names];
}

/** The tool names the runtime will report, and the sheet line each one belongs to. */
function namesIn(files: Files, pageUrl: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const tool of toolsOf(files)) {
    for (const ref of refsOf(tool)) {
      const { itemId, item } = classify(files, ref, pageUrl);
      if (!itemId || typeof ref !== "string") continue;
      const name = item?.kind === "peer" && item.url && !(ref in files.links) ? safeName(new URL(item.url).pathname.replace(/^\//, "")) : safeName(ref);
      names.set(name, itemId);
    }
  }
  const actions = isObject(files.manifest.actions) && Array.isArray(files.manifest.actions.agentTools) ? files.manifest.actions.agentTools : [];
  for (const action of actions) if (!names.has(`website_${action}`)) names.set(`website_${action}`, `function:${action}`);
  return names;
}

export { ReadError };
