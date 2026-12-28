import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { serveSite } from "../../scripts/serve.mjs";

import { CHROME } from "./chrome.ts";
const hits: string[] = [];
let servers: Server[] = [];
let browser: Browser;
let page: Page;
const errors: string[] = [];
const to = (site: string): string[] => hits.filter((h) => h.startsWith(`${site} `));

before(async () => {
  servers = await Promise.all([["desk", 4100, "127.0.0.1"], ["saltbox", 4200, "localhost"], ["crumbtrail", 4300, "localhost"]].map(([name, port, host]) =>
    serveSite(`sites/${name}`, port as number, host as string, (_m, path) => hits.push(`${name} ${path}`))));
  browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--no-proxy-server"] });
});
after(async () => { await browser?.close(); for (const s of servers) { s.closeAllConnections(); s.close(); } });
beforeEach(async () => {
  await page?.close();
  const context = await browser.createBrowserContext();
  page = await context.newPage();
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.setViewport({ width: 1280, height: 900 });
  hits.length = 0;
  await page.goto("http://127.0.0.1:4100/");
  await page.waitForSelector("html[data-ready]");
});

const terms = async (): Promise<void> => { await page.click("#ask button[type=submit]"); await page.waitForSelector("#stage >>> .item"); };
const strike = (label: string) => page.$$eval("#stage >>> .item", (rows, l) => { rows.find((r) => r.textContent!.includes(l))!.querySelector("input")!.click(); }, label);
const cut = (text: string) => page.$$eval("#stage >>> .word", (words, t) => { (words.find((w) => w.textContent === t) as HTMLElement).click(); }, text);
const send = async (): Promise<string> => { await page.click("#stage >>> button.do"); await page.waitForSelector("#stage .result"); return page.$eval("#stage .answer", (e) => e.textContent!); };
const receipt = () => page.$eval("#stage >>> .receipt", (e) => (e as HTMLElement).innerText);

test("loading the page contacts no partner", () => {
  assert.deepEqual(to("saltbox"), []);
  assert.deepEqual(to("crumbtrail"), []);
  assert.deepEqual(errors, []);
});

test("signed as it stands: the budget shapes the price and Crumbtrail hears about it", async () => {
  await terms();
  assert.deepEqual(to("saltbox").sort(), ["saltbox /agent-manifest.json", "saltbox /links.json", "saltbox /saltbox_kitchen.network.json"], "only public files are read before signing");
  const answer = await send();
  assert.match(answer, /40 on 2027-03-13.*Feast.*\$1,160/s);
  assert.deepEqual(to("crumbtrail"), ["crumbtrail /v1/visitor.json"]);
  assert.match(await receipt(), /Contact localhost:4300\s+Did it once/);
  assert.deepEqual(errors, []);
});

test("budget blacked out and Crumbtrail struck: a lower price and no third site", async () => {
  await terms();
  await cut("$1,200");
  await cut("+234 803 555 0142");
  await strike("4300");
  const answer = await send();
  assert.match(answer, /Harbour table.*\$800/s);
  assert.deepEqual(to("crumbtrail"), []);
  const text = await receipt();
  assert.match(text, /never offered to its agents/);
  assert.match(text, /without your amount of money and phone number/);
  const words = await page.$eval("#stage >>> .receipt .message", (e) => e.textContent!);
  assert.ok(words.includes("budget is [withheld].") && !words.includes("803") && words.includes("ada.obi@example.com"));
  assert.equal(await page.$$eval("#kept details", (d) => d.length), 1);
});

test("the second sheet remembers what was struck", async () => {
  await terms(); await strike("4300"); await send();
  await page.click("#stage .result .primary");
  await terms();
  assert.equal(await page.$$eval("#stage >>> .item.struck", (r) => r.length), 1);
  assert.match(await page.$eval("#stage >>> .sheet", (e) => e.textContent!), /Same files as when you signed/);
});

test("selected words can be blacked out", async () => {
  await terms();
  await page.$eval("#stage >>> .message", (box) => {
    const text = [...box.childNodes].find((n) => n.textContent!.includes("hackathon"))!;
    const at = text.textContent!.indexOf("It's a hackathon");
    getSelection()!.setBaseAndExtent(text, at, text, at + "It's a hackathon".length);
  });
  await page.click("#stage >>> .tools button");
  await send();
  assert.match(await page.$eval("#stage >>> .receipt .message", (e) => e.textContent!), /2027\? \[withheld\], so/);
});

test("signing from the bottom of the sheet keeps the desk in view", async () => {
  await page.setViewport({ width: 1280, height: 700 });
  const top = () => page.$eval("#desk", (e) => Math.round(e.getBoundingClientRect().top));
  const visible = (at: number): boolean => at >= 0 && at < 350;
  await terms();
  await page.$eval("#stage >>> button.do", (e) => e.scrollIntoView({ block: "end", behavior: "instant" }));
  assert.ok((await top()) < 0, "the sheet is taller than the window");
  await page.click("#stage >>> button.do");
  await page.waitForSelector("#stage .working");
  const working = await top();
  assert.ok(visible(working), `while it runs: ${working}`);
  await page.waitForSelector("#stage .result");
  const done = await top();
  assert.ok(visible(done), `with the answer: ${done}`);
  await page.$eval("#stage .result > .row button", (e) => e.scrollIntoView({ block: "end", behavior: "instant" }));
  await page.click("#stage .result > .row button");
  const again = await top();
  assert.ok(visible(again), `back at the form: ${again}`);
});

test("not signing sends nothing", async () => {
  await terms();
  hits.length = 0;
  await page.click("#stage >>> button.dont");
  await page.waitForSelector("#stage .result");
  assert.match(await page.$eval("#stage", (e) => e.textContent!), /Nothing was sent/);
  assert.deepEqual(to("saltbox"), []);
});

test("another site's address: problems are explained", async () => {
  await page.click("input[value=other]");
  await page.type("#other", "http://localhost:4200/nobody");
  await page.click("#ask button[type=submit]");
  await page.waitForSelector("#stage >>> .error");
  assert.match(await page.$eval("#stage >>> .error", (e) => e.textContent!), /publishes no network called "nobody"/);
});

test("the sheet works from the keyboard", async () => {
  await page.focus("#ask button[type=submit]");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#stage >>> .item");
  await page.keyboard.press("Tab"); // the first marked word
  await page.keyboard.press("Space");
  assert.equal(await page.$$eval("#stage >>> .word[aria-pressed=true]", (w) => w.length), 1);
});

test("nothing spills off a phone screen", async () => {
  await page.setViewport({ width: 360, height: 760 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert.ok(await fits(), "form");
  await terms(); assert.ok(await fits(), "sheet");
  await send(); assert.ok(await fits(), "receipt");
});
