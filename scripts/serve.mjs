// Serves sites/ on this computer, each on its own origin, with the headers in its vercel.json.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };

/**
 * Start one site. onRequest hears every path asked for, which the browser tests use.
 * @param {string} folder @param {number} port @param {string} host
 * @param {(method: string, path: string) => void} [onRequest]
 */
export async function serveSite(folder, port, host, onRequest = () => {}) {
  const rules = JSON.parse(await readFile(join(folder, "vercel.json"), "utf8")).headers;
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
    onRequest(request.method, path);
    for (const rule of rules) if (rule.source === "/(.*)" || rule.source === path) for (const { key, value } of rule.headers) response.setHeader(key, value);
    response.setHeader("Cache-Control", "no-store");
    const file = normalize(join(folder, path.endsWith("/") ? `${path}index.html` : path));
    try {
      if (!file.startsWith(normalize(folder)) || request.method !== "GET" && request.method !== "HEAD") throw new Error("no");
      const body = await readFile(file);
      response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(request.method === "HEAD" ? undefined : body);
    } catch { response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found"); }
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(port, host, resolve));
  return server;
}

if (import.meta.main ?? process.argv[1]?.endsWith("serve.mjs")) {
  const origins = JSON.parse(await readFile("origins.local.json", "utf8"));
  for (const [name, origin] of Object.entries(origins)) {
    const { hostname, port } = new URL(origin);
    await serveSite(join("sites", name), Number(port), hostname);
    console.log(`${name.padEnd(11)} ${origin}/`);
  }
  console.log("\nOpen the desk address in your browser. Press Ctrl+C to stop.");
}
