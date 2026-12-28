/**
 * Adds the one line to the challenge's own guesthouse example, changes nothing else, and
 * has it call the harbor tours example. Needs a copy of the agentic-web repository:
 *   AGENTIC_WEB=../agentic-web npm run test:browser
 */
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import puppeteer from "puppeteer-core";
import { serveSite } from "../../scripts/serve.mjs";
import { CHROME } from "./chrome.ts";

const REPO = process.env.AGENTIC_WEB ?? "../agentic-web";

test("one line covers the official example sites", { skip: !existsSync(join(REPO, "examples")) && "no agentic-web repository" }, async () => {
  const work = mkdtempSync(join(tmpdir(), "countersign-"));
  const open = JSON.stringify({ headers: [{ source: "/(.*)", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] }] });
  for (const name of ["guesthouse_agentified", "harbor_tours_agentified"]) {
    cpSync(join(REPO, "examples", name), join(work, name), { recursive: true });
    writeFileSync(join(work, name, "vercel.json"), open);
  }
  const index = join(work, "guesthouse_agentified/index.html");
  cpSync("sites/desk/countersign.js", join(work, "guesthouse_agentified/countersign.js"));
  writeFileSync(index, readFileSync(index, "utf8").replace("</head>", '<script type="module" src="countersign.js" data-countersign></script></head>'));

  const hits: string[] = [];
  const servers = [await serveSite(join(work, "guesthouse_agentified"), 8080, "127.0.0.1"), await serveSite(join(work, "harbor_tours_agentified"), 8081, "localhost", (_m, p) => hits.push(p))];
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--no-proxy-server"] });
  try {
    const page = await browser.newPage();
    const prompts: string[] = [];
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
      if (!request.url().includes("api.otari.ai")) return void request.continue();
      if (request.method() === "OPTIONS") return void request.respond({ status: 204, headers: cors });
      if (!request.url().endsWith("/chat/completions")) return void request.respond({ status: 200, headers: cors, contentType: "application/json", body: '{"data":[]}' });
      const body = JSON.parse(request.postData()!);
      const partner = body.tools?.map((t: { function: { name: string } }) => t.function.name).find((n: string) => n.includes("harbor_tours"));
      const done = body.messages.at(-1).role === "tool";
      if (!partner) prompts.push(JSON.stringify(body.messages));
      const delta = partner && !done ? { tool_calls: [{ index: 0, id: "c", function: { name: partner, arguments: JSON.stringify({ request: "Seal trip for 2 on 2027-04-02? Mail ada@example.com" }) } }] } : { content: partner ? "Passed on." : "We sail daily." };
      void request.respond({ status: 200, headers: cors, contentType: "text/event-stream", body: `data: ${JSON.stringify({ model: "m", choices: [{ delta, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n` });
    });
    await page.evaluateOnNewDocument(() => sessionStorage.setItem("nsweb-byok-key", "otk_test_0000000000000000"));
    await page.goto("http://127.0.0.1:8080/");
    await page.waitForFunction(() => (window as unknown as { __nsweb?: unknown }).__nsweb);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await page.evaluate(() => { void (window as unknown as { __nsweb: { engine: { run(t: string): Promise<string> } } }).__nsweb.engine.run("Book me a seal trip"); });

    await page.waitForSelector("dialog[open] >>> h2");
    assert.equal(await page.$eval("dialog[open] >>> h2", (e) => e.textContent), "Contact localhost:8081?");
    assert.deepEqual(hits, [], "nothing contacted yet");
    await page.click("dialog[open] >>> button.do");
    await page.waitForSelector("dialog[open] >>> .item");
    await page.click("dialog[open] >>> .word");
    await page.click("dialog[open] >>> button.do");
    await page.waitForSelector("countersign-tab >>> button");
    assert.ok(prompts.length && prompts.every((p) => !p.includes("ada@example.com") && p.includes("[withheld]")));
    await page.click("countersign-tab >>> button");
    assert.match(await page.$eval("dialog[open] >>> .receipt", (e) => e.textContent!), /The terms held.*without your email address/s);
  } finally {
    await browser.close();
    for (const s of servers) { s.closeAllConnections(); s.close(); }
  }
});
