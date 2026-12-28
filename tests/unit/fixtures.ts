import type { Json } from "../../src/lib/types.ts";

export const PAGE = "https://me.example/";
export const URL_ = "https://cafe.example/desk/cafe";
export interface Site { [path: string]: unknown }

/** A stand-in for the web: only these files exist, and every request is written down. */
export function web(files: Site) {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    seen.push({ url, init });
    const body = files[url];
    if (body instanceof Response) return body.clone();
    return body === undefined ? new Response("", { status: 404 }) : new Response(typeof body === "string" ? body : JSON.stringify(body));
  }) as typeof globalThis.fetch;
  return { fetch, seen };
}
export const manifest = (more: Json = {}): Json => ({ brand: "Cafe", networks: [{ name: "cafe", front_man: "host", hocon: "./cafe.network.json" }], ...more });
export const agent = (name: string, tools: unknown[] = [], instructions = "Help the visitor."): Json => ({ name, function: { description: `The ${name}` }, instructions, tools });
export const site = (tools: unknown[], more: { manifest?: Json; network?: Json; links?: unknown } = {}): Site => ({
  "https://cafe.example/desk/agent-manifest.json": manifest(more.manifest),
  "https://cafe.example/desk/cafe.network.json": { tools, ...more.network },
  ...(more.links ? { "https://cafe.example/desk/links.json": more.links } : {}),
});
export const CAFE = new Set(["https://cafe.example"]);
