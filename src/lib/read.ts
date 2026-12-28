import { parseHocon } from "../../vendor/runtime/hocon.js";
import type { Files, Json } from "./types.ts";

const MAX_CHARS = 2_000_000;
const TIMEOUT_MS = 15_000;

/** The partner cannot be read. The message is written for the visitor. */
export class ReadError extends Error {}

/** A file lives on a site the visitor has not agreed to contact yet. */
export class NeedsOrigin extends ReadError {
  readonly origin: string;
  constructor(origin: string, what: string) {
    super(`${what} is kept on another site, ${hostOf(origin)}.`);
    this.origin = origin;
  }
}

export interface ReadOptions {
  fetch: typeof fetch;
  /** Origins the visitor has agreed to read files from. */
  allowed: ReadonlySet<string>;
}

export const isObject = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
export const hostOf = (url: string): string => {
  try { return new URL(url).host; } catch { return url; }
};
const isLoopback = (url: URL): boolean => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.hostname.endsWith(".localhost");

/** Split a network's address the way the spec does (section 3.2): site folder, then name. */
export function splitAddress(address: string): { url: string; base: string; origin: string; name: string } {
  let parsed: URL;
  try { parsed = new URL(address.trim()); } catch {
    throw new ReadError("That is not a full web address. It should look like https://site.example/network_name.");
  }
  if (parsed.username || parsed.password) throw new ReadError("An address with a user name or password in it can't be used.");
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback(parsed))) {
    throw new ReadError("The address has to start with https://.");
  }
  const segment = parsed.pathname.split("/").filter(Boolean).pop();
  if (!segment || parsed.pathname.endsWith("/")) {
    throw new ReadError("The address has to end with the network's name, such as https://site.example/network_name.");
  }
  let name = segment;
  try { name = decodeURIComponent(segment); } catch { /* keep it as written */ }
  const base = new URL("./", parsed).href.replace(/\/$/, "");
  return { url: `${base}/${segment}`, base, origin: parsed.origin, name };
}

/** Join a file path to the site folder, as the reference runtime does. */
function fileUrl(base: string, path: string): string {
  return /^https?:\/\//i.test(path) ? new URL(path).href : new URL(base + (path.startsWith("/") ? path : `/${path}`)).href;
}

async function readText(url: string, what: string, options: ReadOptions): Promise<string | null> {
  const origin = new URL(url).origin;
  if (!options.allowed.has(origin)) throw new NeedsOrigin(origin, what);
  let response: Response;
  try {
    response = await options.fetch(url, {
      credentials: "omit", redirect: "manual", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ReadError(`${what} could not be read. ${hostOf(url)} did not answer, or does not let other sites read it.`);
  }
  // A redirect is a new destination (spec section 5), so it is never followed quietly.
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    throw new ReadError(`${hostOf(url)} tried to send this request on to another address. Use the partner's final address instead.`);
  }
  if (response.status === 404) return null;
  if (!response.ok) throw new ReadError(`${what} could not be read. ${hostOf(url)} answered ${response.status}.`);
  const text = await response.text();
  if (text.length > MAX_CHARS) throw new ReadError(`${what} is too large to review.`);
  return text;
}

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Read a partner's public files. Nothing about the visitor's request goes with these
 * reads: no message, no cookies, no referrer.
 */
export async function readFiles(address: string, options: ReadOptions): Promise<Files> {
  const { url, base, origin, name } = splitAddress(address);
  const manifestUrl = `${base}/agent-manifest.json`;
  const manifestText = await readText(manifestUrl, "The site's agent-manifest.json", options);
  if (manifestText === null) throw new ReadError(`${hostOf(base)} publishes no agent-manifest.json, so there are no terms to read.`);
  let manifest: unknown;
  try { manifest = JSON.parse(manifestText); } catch { /* handled below */ }
  if (!isObject(manifest) || !Array.isArray(manifest.networks)) throw new ReadError("The site's agent-manifest.json is not a valid list of networks.");
  const entry = manifest.networks.find((n): n is Json => isObject(n) && n.name === name);
  if (!entry) {
    const names = manifest.networks.filter(isObject).map((n) => String(n.name)).slice(0, 5).join(", ");
    throw new ReadError(`This site publishes no network called "${name}". It publishes: ${names || "none"}.`);
  }
  if (typeof entry.hocon !== "string" || !entry.hocon) throw new ReadError("The site's manifest does not say where the network file is.");
  const networkUrl = fileUrl(base, entry.hocon);
  const linksUrl = `${base}/links.json`;
  const [networkText, linksText] = await Promise.all([
    readText(networkUrl, "The network file", options),
    readText(linksUrl, "links.json", options).catch(() => null), // optional, and callers ignore a bad one
  ]);
  if (networkText === null) throw new ReadError("The network file named in the site's manifest does not exist.");
  let network: unknown;
  try { network = JSON.parse(networkText); } catch {
    try { network = parseHocon(networkText); } catch { /* handled below */ }
  }
  if (!isObject(network)) throw new ReadError("The network file is not valid JSON or HOCON.");
  const links: Record<string, string> = {};
  if (isObject(network.links)) for (const [k, v] of Object.entries(network.links)) if (typeof v === "string") links[k] = v;
  try {
    const doc: unknown = JSON.parse(linksText ?? "{}");
    const own = isObject(doc) && isObject(doc.networks) ? doc.networks[name] : null;
    if (isObject(own)) for (const [k, v] of Object.entries(own)) if (typeof v === "string") links[k] = v;
  } catch { /* a broken links.json is ignored, as the runtime ignores it */ }
  return {
    url, base, origin, name, manifestUrl, networkUrl, linksUrl, manifest, links,
    network: expand(network),
    digest: await sha256([manifestText, networkText, linksText ?? ""].join("\u0000")),
  };
}

/**
 * Fill in the file's own shorthand ({name} strings and shared values) before anything is
 * reviewed. An address can hide behind it: "url": "{x}" says nothing until it is filled in.
 */
export function expand(network: Json): Json {
  const commondefs = isObject(network.commondefs) ? network.commondefs : {};
  const strings = isObject(commondefs.replacement_strings) ? commondefs.replacement_strings : {};
  const values = isObject(commondefs.replacement_values) ? commondefs.replacement_values : {};
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]));
    if (typeof value !== "string") return value;
    if (Object.hasOwn(values, value)) return values[value];
    return value.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key: string) => (Object.hasOwn(strings, key) ? String(strings[key]) : match));
  };
  const { commondefs: _used, ...rest } = network;
  const out = walk(rest) as Json;
  if (Array.isArray(out.tools)) for (const tool of out.tools) if (isObject(tool) && typeof tool.name === "string") tool.name = tool.name.trim();
  return out;
}
