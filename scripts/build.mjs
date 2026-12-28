// Builds the three websites into sites/. Each one is plain static files.
//   node scripts/build.mjs          for this computer (origins.local.json)
//   node scripts/build.mjs --live   for the web (origins.live.json)
import { cp, mkdir, readFile, rm, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";

const live = process.argv.includes("--live");
const origins = JSON.parse(await readFile(live ? "origins.live.json" : "origins.local.json", "utf8"));
for (const [name, origin] of Object.entries(origins)) {
  if (new URL(origin).origin !== origin) throw new Error(`${name}: write the origin alone, such as https://site.example, with no "/" at the end.`);
}
const words = { ...origins, saltboxHost: new URL(origins.saltbox).host, crumbtrailHost: new URL(origins.crumbtrail).host };
const fill = (text) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => { if (!(key in words)) throw new Error(`Unknown word {{${key}}}`); return words[key]; });
const LICENSE_NOTE = "/*! Countersign, Apache-2.0. Includes the HOCON parser of the agentic-web reference runtime (nsdeploy), Apache-2.0. */";

async function site(name) {
  const out = join("sites", name);
  // Clear the last build, but keep the folder's link to its Vercel project.
  for (const old of await readdir(out).catch(() => [])) if (old !== ".vercel" && old !== ".gitignore") await rm(join(out, old), { recursive: true, force: true });
  await cp(join("src", name, "public"), out, { recursive: true });
  for (const file of await readdir(out, { recursive: true })) {
    if (/\.(html|css)$/.test(file)) await writeFile(join(out, file), fill(await readFile(join(out, file), "utf8")));
  }
  await cp("LICENSE", join(out, "LICENSE.txt")).catch(() => {});
  return out;
}

async function agentic(name, config) {
  const out = await site(name);
  await cp("vendor/runtime", join(out, "runtime"), { recursive: true });
  const assets = { name: "site-files", setup(b) {
    b.onResolve({ filter: /^countersign$/ }, () => ({ path: "/countersign.js", external: true }));
    b.onResolve({ filter: /^runtime\// }, (a) => ({ path: `/${a.path}`, external: true }));
  } };
  await build({ entryPoints: ["src/lib/index.ts"], outfile: join(out, "countersign.js"), bundle: true, format: "esm", target: "es2022", minify: true, legalComments: "none", banner: { js: LICENSE_NOTE } });
  await build({
    entryPoints: { site: `src/${name}/main.ts`, "site-actions": `src/${name}/site-actions.ts`, "bridge/bridge-actions": `src/${name}/bridge-actions.ts` },
    outdir: out, bundle: true, splitting: true, format: "esm", target: "es2022", chunkNames: "js/[name]-[hash]", plugins: [assets],
  });
  const styles = join(out, "styles.css");
  await writeFile(styles, `${await readFile("vendor/templates/assistant.css", "utf8")}\n${await readFile(styles, "utf8")}`);
  await mkdir(join(out, "fonts"), { recursive: true });
  await cp(`node_modules/@fontsource-variable/${config.font}/files/${config.fontFile}`, join(out, "fonts", `${config.font}.woff2`));
  await cp(`node_modules/@fontsource-variable/${config.font}/LICENSE`, join(out, "fonts", "OFL.txt"));

  const network = JSON.parse(fill(await readFile(`src/${name}/network.json`, "utf8")));
  const json = (path, value) => writeFile(join(out, path), `${JSON.stringify(value, null, 2)}\n`);
  await json(`${config.network}.network.json`, network);
  await json("agent-manifest.json", {
    brand: config.brand,
    networks: [{ name: config.network, front_man: network.tools[0].name, hocon: `./${config.network}.network.json`, description: network.metadata.description, sample_queries: network.metadata.sample_queries, tags: ["agentified-website"] }],
    llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" },
    allowed_peers: config.peers, peer_policy: { mode: config.openPeers ? "open" : "closed", deny_origins: [], note: config.policy },
    theme: { primary: config.color },
    linking: { protocol: "nsdeploy-link/v1", exports: [{ network: config.network, front_man: network.tools[0].name, aliases: [config.network], url: config.network }], imports: [], link_updates: { mode: "browser-local" } },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: config.actions },
  });
  await json("links.json", { version: 1, networks: { [config.network]: config.links } });
  await cp("vendor/templates/action-bridge.html", join(out, "bridge/action-bridge.html"));
  await json("bridge/agent-manifest.json", { networks: [{ name: config.network }], actions: { version: 1, module: "./bridge-actions.js" } });
  return out;
}

const PUBLIC = ["/agent-manifest.json", "/links.json"];
const PAGE_POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; frame-src https: http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'self'; form-action 'self'";
const WORKER_POLICY = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
const header = (source, values) => ({ source, headers: Object.entries(values).map(([key, value]) => ({ key, value })) });
/** Hosting rules, as a vercel.json. scripts/serve.mjs reads the same file. */
async function hosting(out, open, page = true) {
  await writeFile(join(out, "vercel.json"), `${JSON.stringify({
    headers: [
      header("/(.*)", { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" }),
      ...(page ? [header("/", { "Content-Security-Policy": PAGE_POLICY }), header("/index.html", { "Content-Security-Policy": PAGE_POLICY }), header("/runtime/sandbox-worker.js", { "Content-Security-Policy": WORKER_POLICY })] : []),
      ...open.map((path) => header(path, { "Access-Control-Allow-Origin": "*" })),
    ],
  }, null, 2)}\n`);
}

const desk = await agentic("desk", {
  brand: "Countersign", network: "countersign_desk", font: "archivo", fontFile: "archivo-latin-wdth-normal.woff2", color: "#1b3fc4",
  peers: [origins.saltbox], openPeers: true, policy: "The visitor picks the partner and signs its terms before any contact.",
  links: { partner: `${origins.saltbox}/saltbox_kitchen` }, actions: ["check_message", "read_terms", "list_receipts", "clear_receipts"],
});
await hosting(desk, [...PUBLIC, "/countersign_desk.network.json", "/countersign.js"]);
const saltbox = await agentic("saltbox", {
  brand: "Saltbox Kitchen", network: "saltbox_kitchen", font: "gabarito", fontFile: "gabarito-latin-wght-normal.woff2", color: "#173a5e",
  peers: [], openPeers: false, policy: "Calls no other agent networks.", links: {}, actions: ["get_menu", "quote_event", "hold_date"],
});
await hosting(saltbox, [...PUBLIC, "/saltbox_kitchen.network.json"]);
await hosting(await site("crumbtrail"), ["/v1/visitor.json"], false);
console.log(`Built for ${live ? "the web" : "this computer"}:\n${Object.entries(origins).map(([k, v]) => `  sites/${k}  ->  ${v}`).join("\n")}`);
