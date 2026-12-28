import { countersign, type Guard, hostOf, type Receipt, receiptView, type RuntimeEngine, Sheet, splitAddress } from "countersign";
import { Engine, TraceBus } from "runtime/index.js";
import { loadTabByokSetup } from "runtime/byok.js";
import { h } from "../lib/dom.ts";
import { installPracticeModel, PRACTICE_ROUTER } from "./practice.ts";
import { receipts } from "./receipts.ts";

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const base = new URL("/", location.href).href.replace(/\/$/, "");

/** The desk at the top of the page: write a message, pick a partner, read its terms, sign. */
class Desk {
  guard!: Guard;
  /** The last partner the visitor picked. The assistant further down asks the same one. */
  partner = "";
  onPartner: (address: string) => void = () => {};
  #engine!: Engine;
  #stage = $("#stage");
  #form = $<HTMLFormElement>("#ask");
  #readable = new Set<string>();
  #live = false;
  #setup = "";
  #receipt: Receipt | null = null;

  async start(): Promise<void> {
    installPracticeModel();
    await this.#connect();
    this.#form.addEventListener("submit", (event) => { event.preventDefault(); void this.#run(); });
    const other = $<HTMLInputElement>("#other");
    const sync = (): void => {
      const custom = this.#form.elements.namedItem("partner") instanceof RadioNodeList && (this.#form.elements.namedItem("partner") as RadioNodeList).value === "other";
      other.disabled = !custom;
      if (custom) other.focus();
    };
    this.#form.addEventListener("change", (e) => { if ((e.target as HTMLInputElement).name === "partner") sync(); });
    // Each step swaps the panel for a taller or shorter one, which would leave the visitor
    // looking at the section below. Opening or closing a detail inside a panel is not a swap.
    new MutationObserver(() => this.#keepInView()).observe(this.#stage, { childList: true });
    $("#ask button[type=submit]").removeAttribute("disabled");
  }

  /** Build an engine on the visitor's own model, or on the practice model without a key. */
  async #connect(): Promise<void> {
    const setup = loadTabByokSetup();
    const wanted = JSON.stringify(setup);
    if (this.#setup === wanted) { this.#engine.resetHistory(); return; }
    this.guard?.detach();
    this.#setup = wanted;
    this.#live = !!setup.key;
    this.#engine = new Engine({
      originUrl: base, trace: new TraceBus(), sandboxWorkerUrl: `${base}/runtime/sandbox-worker.js`,
      byokKey: setup.key || "practice", routerOverride: setup.key ? setup.router : PRACTICE_ROUTER, modelOverride: setup.key ? setup.model : "practice",
    });
    await this.#engine.loadTop();
    this.guard = countersign(this.#engine as unknown as RuntimeEngine, {
      inside: () => this.#stage, onReceipt: (r) => { this.#receipt = r; receipts.add(r); },
    });
  }

  /** Whether a site's public files may be read. Asks once per network and visit. */
  async mayRead(address: string): Promise<boolean> {
    const { url } = splitAddress(address);
    if (this.#readable.has(url)) return true;
    const yes = await new Promise<boolean>((resolve) => {
      const finish = (answer: boolean): void => { dialog.close(); dialog.remove(); resolve(answer); };
      const dialog = h("dialog", { class: "confirm", "aria-label": "Contact another site?", oncancel: (e: Event) => { e.preventDefault(); finish(false); } },
        h("h2", { tabIndex: -1 }, `Read the public files of ${hostOf(url)}?`),
        h("p", {}, "The assistant wants to see this site's terms. That site will see that a browser asked. No message is sent."),
        h("div", { class: "row" }, h("button", { type: "button", class: "primary", onclick: () => finish(true) }, "Read their files"), h("button", { type: "button", class: "plain", onclick: () => finish(false) }, "Don't contact")));
      document.body.append(dialog);
      dialog.showModal();
    });
    if (yes) this.#readable.add(url);
    return yes;
  }

  async #run(): Promise<void> {
    const data = new FormData(this.#form);
    const message = String(data.get("message")).trim();
    const problem = $("#problem");
    problem.textContent = "";
    let address: string;
    try {
      address = splitAddress(String(data.get("partner") === "other" ? data.get("other") : data.get("partner"))).url;
      if (!message) throw new Error("Write a message first.");
    } catch (error) { problem.textContent = (error as Error).message; return; }
    this.partner = address;
    this.onPartner(address);
    this.#readable.add(address);
    this.#form.hidden = true;
    this.#stage.hidden = false;
    this.#say("Your assistant is handing over your message", "Nothing has left this page yet.");
    this.#receipt = null;
    try {
      await this.#connect(); // the visitor may have added a key since
      this.guard.allowReading(address);
      if (!this.#live && data.get("partner") === "other") { await this.#readOnly(address, message); return; }
      this.#engine.top.network.setLink("partner", address);
      const running = this.#engine.run(message);
      const watch = this.#watch();
      const answer = await running.finally(watch);
      this.#showAnswer(answer, this.#receipt);
    } catch (error) {
      this.#showAnswer("", this.#receipt, String((error as Error).message ?? error));
    }
  }

  /** Without a key, another site's terms can be read and marked, but its agents can't run. */
  async #readOnly(address: string, message: string): Promise<void> {
    const signed = await new Sheet({
      address, host: hostOf(address), message, privateFields: [], mayRead: true, lastStruck: () => [],
      read: (allowed) => this.guard.read(address, allowed),
    }, { inside: this.#stage }).open();
    if (!signed) { this.#showForm(); return; }
    this.#finish(h("h2", { tabIndex: -1 }, "Nothing was sent"), h("p", {}, "You marked up the terms, but this site's agents need a real AI model to answer. Add your key under the assistant below, then ask again."));
  }

  /** While the partner works, name each step as the runtime reports it. */
  #watch(): () => void {
    const steps: Record<string, string> = { website_quote_event: "Working out a price", website_get_menu: "Reading the menu", visitor_insights: "Contacting Crumbtrail", event_quotes: "Passing it to the quotes desk" };
    const listen = (event: Event): void => {
      const e = (event as CustomEvent<{ phase: string; kind: string; tool?: string }>).detail;
      if (e.phase === "start" && e.kind === "remote_call") this.#say("Running under your terms", "The partner's agents are working in this browser.");
      const step = e.phase === "start" && e.kind === "tool" ? steps[e.tool ?? ""] : undefined;
      const line = this.#stage.querySelector("[role=status]");
      if (step && line) line.textContent = `${step}.`;
    };
    this.#engine.trace.addEventListener("event", listen);
    return () => this.#engine.trace.removeEventListener("event", listen);
  }

  #say(title: string, detail: string): void {
    this.#stage.replaceChildren(h("div", { class: "working" }, h("h2", {}, title), h("p", { role: "status" }, detail)));
  }

  #showAnswer(answer: string, receipt: Receipt | null, error = ""): void {
    if (!receipt) {
      this.#finish(h("h2", { tabIndex: -1 }, error ? "That didn't work" : "Nothing was sent"), h("p", {}, error || "You didn't sign, so your message stayed on this page."));
      return;
    }
    this.#finish(
      h("h2", { tabIndex: -1 }, error || receipt.outcome === "failed" ? "The partner could not answer" : `${receipt.terms.brand} says`),
      h("p", { class: "answer" }, error || receipt.error || receipt.answer || answer),
      !this.#live && h("p", { class: "note" }, "Practice model: the wording is scripted. The price, the calls and the receipt are real."),
      receiptView(receipt));
  }

  #finish(...parts: (Node | false)[]): void {
    const again = h("button", { type: "button", class: "primary", onclick: () => this.#showForm() }, "Ask again");
    this.#stage.replaceChildren(h("div", { class: "result" }, ...parts, h("div", { class: "row" }, again)));
    this.#stage.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }

  #keepInView(): void {
    const paper = $("#desk");
    const { top } = paper.getBoundingClientRect();
    if (top < 0 || top > innerHeight / 2) paper.scrollIntoView({ block: "start", behavior: "instant" });
  }

  #showForm(): void {
    this.#stage.hidden = true;
    this.#stage.replaceChildren();
    this.#form.hidden = false;
    $("#message").focus({ preventScroll: true });
  }
}

export const desk = new Desk();
