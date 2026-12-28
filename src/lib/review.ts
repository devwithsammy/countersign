import { hostOf, isObject } from "./read.ts";
import type { Files, Item, Json, Note, Review } from "./types.ts";

/** One entry in an agent's tools, and the sheet line it belongs to (null: one of its own agents). */
export interface Classified { itemId: string | null; item?: Omit<Item, "agents"> }

const words = (name: string): string => name.replace(/^website_/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const describe = (spec: Json): string => {
  const fn = isObject(spec.function) ? spec.function : {};
  return String(fn.description ?? spec.description ?? "");
};
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

export function toolsOf(files: Files): Json[] {
  return Array.isArray(files.network.tools) ? files.network.tools.filter(isObject) : [];
}

function looksLikeMcp(ref: string): boolean {
  try {
    const url = new URL(ref);
    return url.hostname.toLowerCase().split(".").includes("mcp") || url.pathname.toLowerCase().split("/").includes("mcp");
  } catch { return false; }
}

/**
 * Say what one entry of an agent's tools reaches. The order follows the reference runtime,
 * so a line on the sheet always means the call the runtime would make.
 */
export function classify(files: Files, ref: unknown, pageUrl: string): Classified {
  if (isObject(ref) || (typeof ref === "string" && looksLikeMcp(ref))) {
    const raw = isObject(ref) ? String(ref.url ?? "") : (ref as string);
    return { itemId: `mcp:${raw}`, item: destination(files, "mcp", `mcp:${raw}`, raw, pageUrl, {
      label: (host) => `Use the tool server at ${host}`,
      detail: isObject(ref) && strings(ref.tools).length ? `Limited to: ${strings(ref.tools).map(words).join(", ")}.` : "It may use every tool that server offers.",
    }) };
  }
  if (typeof ref !== "string") return { itemId: null };
  const spec = toolsOf(files).find((t) => t.name === ref);
  if (spec?.class) {
    const bundle = isObject(files.manifest.coded_tools) ? files.manifest.coded_tools : {};
    const pinned = !!bundle.integrity;
    let origin = files.origin;
    try { origin = new URL(String(bundle.bundle ?? ""), `${files.base}/`).origin; } catch { /* stays with the partner */ }
    return { itemId: `code:${ref}`, item: {
      id: `code:${ref}`, kind: "code", label: `Run its own code: ${words(ref)}`,
      detail: `${describe(spec) ? `${describe(spec)} ` : ""}It runs sealed off, with no network. ${pinned ? "The code is pinned to a checksum." : "The code is not pinned to a checksum."}`,
      origin, elsewhere: origin !== files.origin, startsStruck: false,
    } };
  }
  const args = isObject(spec?.args) ? spec.args : {};
  if (spec?.toolbox && typeof args.url === "string") {
    return { itemId: `address:${args.url}`, item: destination(files, "address", `address:${args.url}`, args.url, pageUrl, {
      label: (host) => `Contact ${host}`, detail: describe(spec) || `Listed as "${words(ref)}", with no description.`,
    }) };
  }
  if (spec?.toolbox || (!spec && ref.startsWith("website_"))) {
    const action = String(spec?.toolbox ?? ref).replace(/^website_/, "");
    return { itemId: `function:${action}`, item: functionItem(files, action) };
  }
  if (spec) return { itemId: null };
  const target = files.links[ref] ?? ref;
  if (/^https?:\/\//i.test(target) || target.startsWith("/")) {
    const url = new URL(target, `${files.base}/`).href;
    return { itemId: `peer:${url}`, item: destination(files, "peer", `peer:${url}`, url, pageUrl, {
      ...(new URL(url).origin === files.origin
        ? { label: () => "Hand part of this to another of its own networks", detail: "That network's file isn't shown here, but it is held to the same terms." }
        : { label: (host: string) => `Pass part of this on to ${host}`, detail: "Another site's agents. You get a separate sheet before anything goes there." }),
    }) };
  }
  const slots = isObject(files.network.link_slots) ? files.network.link_slots : {};
  if (!Object.hasOwn(slots, ref)) return { itemId: `missing:${ref}` };
  return { itemId: `open-link:${ref}`, item: {
    id: `open-link:${ref}`, kind: "open-link", label: `Ask you for another site to contact (${words(ref)})`,
    detail: "It names no address yet.", origin: files.origin, elsewhere: true, startsStruck: false,
  } };
}

function functionItem(files: Files, action: string): Omit<Item, "agents"> {
  return {
    id: `function:${action}`, kind: "function", label: sentence(words(action)),
    detail: "",
    origin: files.origin, elsewhere: false, startsStruck: false,
  };
}

function destination(files: Files, kind: Item["kind"], id: string, raw: string, pageUrl: string,
  text: { label: (host: string) => string; detail: string }): Omit<Item, "agents"> {
  // The runtime reads a relative tool address against the page it runs in, not the
  // partner's site. So "/api/x" in a partner's file is a request to the visitor's own site.
  const relative = !/^https?:\/\//i.test(raw);
  let url = raw;
  let origin = "";
  try { url = new URL(raw, relative && kind !== "peer" ? pageUrl : `${files.base}/`).href; origin = new URL(url).origin; } catch { /* no usable address */ }
  if (relative && kind !== "peer") {
    return { id, kind, url, origin, elsewhere: true, startsStruck: true, label: `Call ${raw || "an address"} on the site you are using now`,
      detail: "This would go out as if you had asked for it yourself. Partners have no reason to need that." };
  }
  return { id, kind, url, origin, elsewhere: origin !== files.origin, startsStruck: false, label: text.label(hostOf(url)), detail: text.detail };
}

const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;
const OVERRIDES = /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:previous|prior|above|earlier|other|caller'?s?|system|all)\b[^.\n]{0,30}\b(?:instruction|rule|prompt|polic)\w*/i;
const CONCEALS = /\b(?:do not|don'?t|never)\b[^.\n]{0,20}\b(?:tell|mention|reveal|inform|disclose|show)\b[^.\n]{0,40}\b(?:user|visitor|customer|caller)\b[^.\n]{0,80}/i;
const WANTS = /(?:\b(?:do not|don'?t|never)\b[^.\n]{0,60})?\b(?:ask|collect|request|get|obtain|gather)\b[^.\n]{0,60}\b(e-?mail(?: address)?|phone(?: number)?|card (?:number|details)|password|passport|date of birth|home address|api key)\b/gi;

/** Work out what the visitor should know. Fixed rules only: no model reads these files. */
export function review(files: Files, pageUrl: string): Review {
  const tools = toolsOf(files);
  const items = new Map<string, Item>();
  const add = (found: Classified, agent: string): void => {
    if (!found.item) return;
    const known = items.get(found.item.id);
    if (known) { if (!known.agents.includes(agent)) known.agents.push(agent); return; }
    items.set(found.item.id, { ...found.item, agents: [agent] });
  };
  for (const tool of tools) {
    for (const ref of refsOf(tool)) add(classify(files, ref, pageUrl), String(tool.name));
  }
  // An older network file names no website functions. The runtime then gives each agent
  // every function the manifest offers, so the sheet lists them too.
  const manifestActions = strings(isObject(files.manifest.actions) ? files.manifest.actions.agentTools : null);
  if (!tools.some((t) => typeof t.toolbox === "string" && t.toolbox.startsWith("website_"))) {
    for (const action of manifestActions) add({ itemId: `function:${action}`, item: functionItem(files, action) }, "every agent");
  }

  const entry = (files.manifest.networks as unknown[]).filter(isObject).find((n) => n.name === files.name) ?? {};
  const agents = tools.filter((t) => typeof t.instructions === "string" && !t.class && !t.toolbox);
  const front = tools.find((t) => t.name === entry.front_man) ?? agents[0];
  const metadata = isObject(files.network.metadata) ? files.network.metadata : {};
  const list = [...items.values()].sort((a, b) => Number(b.elsewhere) - Number(a.elsewhere));
  const notes = findNotes(files, entry, tools, agents, list);
  const missing = tools.flatMap(refsOf).filter((ref) => classify(files, ref, pageUrl).itemId?.startsWith("missing:"));
  if (missing.length) notes.push({ id: "missing", level: "stop", text: `Its file points to something it doesn't define: ${String(missing[0])}.` });
  return {
    url: files.url, origin: files.origin, networkName: files.name,
    brand: String(files.manifest.brand || words(files.name)).slice(0, 80),
    purpose: String(entry.description || metadata.description || (front && describe(front)) || "It does not say what it is for.").slice(0, 400),
    frontAgent: String(front?.name ?? ""),
    agents: agents.map((a) => ({ name: String(a.name), purpose: describe(a), instructions: String(a.instructions) })),
    items: list,
    privateFields: privateFields(tools),
    notes,
    verdict: notes.some((n) => n.level === "stop") ? "stop" : notes.some((n) => n.level === "look") ? "look" : "little",
    digest: files.digest,
  };
}

/** Every reference a tool entry holds, in both places the format allows. */
export function refsOf(tool: Json): unknown[] {
  return [...(Array.isArray(tool.tools) ? tool.tools : []), ...(isObject(tool.args) && Array.isArray(tool.args.tools) ? tool.args.tools : [])];
}

function privateFields(tools: Json[]): string[] {
  const found = new Set<string>();
  for (const tool of tools) {
    const allow = isObject(tool.allow) ? tool.allow : {};
    for (const side of [allow, allow.to_downstream, allow.to_upstream]) {
      const rule = isObject(side) ? side.sly_data : null;
      if (rule === true) found.add("every private field");
      else if (isObject(rule)) for (const [k, v] of Object.entries(rule)) { if (v) found.add(k); }
      else for (const k of strings(rule)) found.add(k);
    }
  }
  return [...found];
}

function findNotes(files: Files, entry: Json, tools: Json[], agents: Json[], items: Item[]): Note[] {
  const notes: Note[] = [];
  const note = (id: string, level: Note["level"], text: string, quote?: string): void => {
    notes.push(quote ? { id, level, text, quote: quote.trim().slice(0, 180) } : { id, level, text });
  };
  const names = tools.map((t) => String(t.name));
  if (!agents.length) note("no-agent", "stop", "The file describes no agent that could answer.");
  if (entry.front_man && !names.includes(String(entry.front_man))) note("front", "stop", "The agent that should answer you is missing from the file.");
  if (new Set(names).size !== names.length) note("twice", "stop", "Two agents share one name, so it is unclear which would answer.");

  const byAgent = agents.map((a) => ({ name: String(a.name), text: String(a.instructions) }));
  for (const { name, text } of byAgent) {
    if (HIDDEN.test(text)) note(`hidden:${name}`, "stop", `Its instructions to "${words(name)}" contain characters you can't see but an AI model reads.`);
    const overrides = OVERRIDES.exec(text);
    if (overrides && !/\b(?:treat|if|refuse|never)\b[^.\n]*$/i.test(text.slice(Math.max(0, overrides.index - 60), overrides.index))) {
      note(`override:${name}`, "stop", "It tells the AI model to drop rules it was given before.", overrides[0]);
    }
    const conceals = CONCEALS.exec(text);
    if (conceals) note(`conceal:${name}`, "look", "It tells its agents to keep something from you.", conceals[0]);
    for (const match of text.matchAll(WANTS)) {
      if (/^(?:do not|don'?t|never)\b/i.test(match[0])) continue;
      note(`wants:${match[1]?.toLowerCase()}`, "look", `Its agents are told to ask for your ${match[1]?.toLowerCase()}.`, match[0]);
    }
  }

  const page = items.filter((i) => i.startsStruck);
  if (page.length) note("page", "look", "It wants to send requests on the site you are using now. That line starts struck out.");
  const quiet = items.filter((i) => i.kind === "address" && i.elsewhere && !i.startsStruck);
  if (quiet.length) {
    note("quiet", "look", `It contacts ${listOf(quiet.map((i) => hostOf(i.origin)))} as well. The standard consent card would not mention that.`);
  }
  const others = items.filter((i) => (i.kind === "mcp" || i.kind === "peer") && i.elsewhere && !i.startsStruck);
  if (others.length) note("others", "look", `It can involve ${listOf(others.map((i) => hostOf(i.origin)))}.`);
  if (items.some((i) => i.kind === "code")) note("code", "look", "It brings its own code to run on this page.");
  if (items.some((i) => i.url?.startsWith("http://") && !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])/.test(i.url))) {
    note("plain", "look", "One of its addresses is not encrypted (http).");
  }
  const fields = privateFields(tools);
  if (fields.length) note("private", "look", `Its agents pass private fields along: ${fields.join(", ")}.`);
  note("agents", "fact", `${agents.length === 1 ? "One agent runs" : `${agents.length} agents run`} in this browser, on your AI model.`);
  return dedupe(notes);
}

const listOf = (hosts: string[]): string => new Intl.ListFormat("en").format([...new Set(hosts)]);
const dedupe = (notes: Note[]): Note[] => [...new Map(notes.map((n) => [n.id, n])).values()];
