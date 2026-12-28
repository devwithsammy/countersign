import { h, plural, when } from "./dom.ts";
import type { CallAsk, Decision, PartnerAsk } from "./guard.ts";
import { DETAIL_NAMES, findDetails } from "./message.ts";
import { hostOf, NeedsOrigin } from "./read.ts";
import { openDialog, shadow } from "./styles.ts";
import type { Changes, Detail, Review } from "./types.ts";

export interface SheetOptions {
  /** Show the sheet inside this element instead of in a dialog. */
  inside?: HTMLElement | null;
}

const overlaps = (a: Detail, b: Detail): boolean => a.start < b.end && b.start < a.end;

/** The visitor's side of a partner call: what is sent, what the partner may do, and a signature. */
export class Sheet {
  #ask: PartnerAsk;
  #options: SheetOptions;
  #host = document.createElement("countersign-sheet");
  #body = h("div", { class: "sheet" });
  #dialog: { close: () => void } | null = null;
  #resolve!: (decision: Decision | null) => void;
  #allowed: Set<string>;
  #message: string;
  #details: Detail[];
  #out = new Set<Detail>();
  #struck = new Set<string>();
  #review: Review | null = null;
  #changes: Changes | null = null;
  #before: Element | null = null;

  constructor(ask: PartnerAsk, options: SheetOptions = {}) {
    this.#ask = ask;
    this.#options = options;
    this.#message = ask.message;
    this.#details = findDetails(ask.message);
    this.#allowed = new Set([new URL(ask.address).origin]);
  }

  open(): Promise<Decision | null> {
    this.#before = document.activeElement;
    const done = new Promise<Decision | null>((resolve) => { this.#resolve = resolve; });
    if (this.#options.inside) {
      this.#body.setAttribute("role", "group");
      this.#body.classList.add("inline");
      shadow(this.#host).append(this.#body);
      this.#options.inside.replaceChildren(this.#host);
    } else {
      this.#dialog = openDialog(`Terms for ${this.#ask.host}`, this.#body, () => this.#close(null));
    }
    if (this.#ask.mayRead) void this.#read();
    else this.#showSealed();
    return done;
  }

  #close(decision: Decision | null): void {
    this.#dialog?.close();
    this.#host.remove();
    if (this.#before instanceof HTMLElement && this.#before.isConnected) this.#before.focus();
    this.#resolve(decision);
  }

  #paint(...parts: (Node | null)[]): void {
    this.#body.replaceChildren(...parts.filter((p): p is Node => !!p));
    const title = this.#body.querySelector<HTMLElement>("h2");
    if (title) { title.id = "title"; title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }

  // --- Before anything is contacted ---------------------------------------------------
  #showSealed(problem?: { text: string; origin?: string }): void {
    const origin = problem?.origin;
    this.#paint(
      h("div", { class: "part" },
        h("h2", {}, origin ? `Also read a file from ${hostOf(origin)}?` : `Contact ${this.#ask.host}?`),
        h("p", { class: "soft" }, origin
          ? `${this.#ask.host} keeps part of its terms on another site. Your message still isn't sent.`
          : "The assistant wants to pass a message to this site's agents. Nothing has been contacted yet.")),
      problem && !origin ? h("div", { class: "part" }, h("p", { class: "error", role: "alert" }, problem.text)) : null,
      this.#messagePart(),
      h("div", { class: "part" },
        h("p", {}, "To show you their terms, this page has to read their public files. They will see that a browser asked. They won't see your message."),
        h("div", { class: "buttons" },
          problem && !origin ? null : h("button", { class: "do", type: "button", onclick: () => { if (origin) this.#allowed.add(origin); void this.#read(); } }, "Read their terms"),
          h("button", { class: "dont", type: "button", onclick: () => this.#close(null) }, problem && !origin ? "Close without sending" : "Don't contact"))),
    );
  }

  async #read(): Promise<void> {
    this.#paint(h("div", { class: "part" }, h("h2", {}, `Reading the terms of ${this.#ask.host}`), h("p", { class: "soft", role: "status" }, "Only their public files. Your message stays here.")));
    try {
      const { review, changes } = await this.#ask.read(this.#allowed);
      this.#review = review;
      this.#changes = changes;
      this.#struck = new Set(review.items.filter((i) => i.startsStruck).map((i) => i.id));
      if (changes) {
        // Lines struck last time open struck again.
        for (const id of this.#ask.lastStruck()) if (review.items.some((i) => i.id === id)) this.#struck.add(id);
      }
      this.#showTerms();
    } catch (error) {
      if (error instanceof NeedsOrigin) this.#showSealed({ text: error.message, origin: error.origin });
      else this.#showSealed({ text: String((error as Error).message ?? error) });
    }
  }

  // --- The message ----------------------------------------------------------------------
  #messagePart(): HTMLElement {
    const box = h("div", { class: "message" });
    const status = h("p", { class: "soft", role: "status" });
    const cut = h("button", { class: "small", type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => this.#cutSelection(box, paint) }, "Black out selected words");
    const paint = (): void => {
      box.replaceChildren(...this.#words(paint));
      const found = this.#details.filter((d) => d.kind !== "chosen");
      status.textContent = found.length
        ? `Marked: ${new Intl.ListFormat("en").format([...new Set(found.map((d) => DETAIL_NAMES[d.kind]))])}. Press one to black it out. Blacked-out words are removed before sending.`
        : "Select any words you'd rather not send, then black them out.";
      this.#updateSum();
    };
    paint();
    return h("div", { class: "part" }, h("h3", {}, "Your message, in full"), box, h("div", { class: "tools" }, status, cut));
  }

  #words(repaint: () => void): Node[] {
    const nodes: Node[] = [];
    let at = 0;
    for (const detail of this.#details) {
      if (detail.start > at) nodes.push(document.createTextNode(this.#message.slice(at, detail.start)));
      const text = this.#message.slice(detail.start, detail.end);
      const out = this.#out.has(detail);
      nodes.push(h("button", {
        class: "word", type: "button", "aria-pressed": String(out), "aria-label": `${out ? "Blacked out" : "Black out"}: ${text}`,
        "data-start": String(detail.start),
        onclick: () => {
          if (out) this.#out.delete(detail); else this.#out.add(detail);
          repaint();
          this.#body.querySelector<HTMLElement>(`[data-start="${detail.start}"]`)?.focus();
        },
      }, text));
      at = detail.end;
    }
    if (at < this.#message.length) nodes.push(document.createTextNode(this.#message.slice(at)));
    return nodes;
  }

  #cutSelection(box: HTMLElement, repaint: () => void): void {
    const root = this.#body.getRootNode() as (ShadowRoot & { getSelection?: () => Selection | null });
    const selection = root.getSelection?.() ?? document.getSelection();
    let range: AbstractRange | undefined;
    try { range = selection?.getComposedRanges?.({ shadowRoots: [root] })[0]; } catch { /* older browsers */ }
    range ??= selection?.rangeCount ? selection.getRangeAt(0) : undefined;
    if (!range || range.collapsed || !box.contains(range.startContainer) || !box.contains(range.endContainer)) return;
    const offset = (node: Node, inner: number): number => {
      const before = document.createRange();
      before.setStart(box, 0);
      before.setEnd(node, inner);
      return before.toString().length;
    };
    let start = offset(range.startContainer, range.startOffset);
    let end = offset(range.endContainer, range.endOffset);
    while (start < end && /\s/.test(this.#message[start] ?? "")) start += 1;
    while (end > start && /\s/.test(this.#message[end - 1] ?? "")) end -= 1;
    if (start === end) return;
    const chosen: Detail = { start, end, kind: "chosen" };
    for (const d of this.#details.filter((d) => overlaps(d, chosen))) {
      chosen.start = Math.min(chosen.start, d.start);
      chosen.end = Math.max(chosen.end, d.end);
      this.#out.delete(d);
    }
    this.#details = [...this.#details.filter((d) => !overlaps(d, chosen)), chosen].sort((a, b) => a.start - b.start);
    this.#out.add(chosen);
    selection?.removeAllRanges();
    repaint();
  }

  // --- The terms ------------------------------------------------------------------------
  #sum = h("p", { class: "sum", role: "status" });

  #updateSum(): void {
    const review = this.#review;
    if (!review) return;
    const agreed = review.items.filter((i) => !this.#struck.has(i.id));
    const sites = new Set([hostOf(review.origin), ...agreed.filter((i) => i.origin && i.elsewhere).map((i) => hostOf(i.origin))]);
    const out = this.#out.size ? `with ${plural(this.#out.size, "part")} blacked out` : "with nothing blacked out";
    this.#sum.textContent = `You'd send your message ${out}, agree to ${agreed.length} of ${plural(review.items.length, "line")}, and allow contact with ${new Intl.ListFormat("en").format([...sites])}. No other site.`;
  }

  #showTerms(): void {
    const review = this.#review!;
    const stop = review.verdict === "stop";
    const notes = review.notes.filter((n) => n.level !== "fact");
    this.#paint(
      h("div", { class: "part" },
        h("h2", {}, `Terms for ${review.brand}`),
        h("p", {}, h("span", { class: "address" }, review.url.replace(/^https?:\/\//, ""))),
        h("p", { class: "soft" }, "The site chose that name for itself. The address is what your browser checked."),
        h("p", {}, review.purpose)),
      this.#changesPart(),
      notes.length ? h("div", { class: "part" }, h("h3", {}, stop ? "Why this can't be signed" : "Before you sign"),
        h("ul", { class: "notes" }, ...notes.map((n) => h("li", { class: n.level }, n.text, n.quote ? h("q", {}, n.quote) : null)))) : null,
      stop ? null : this.#messagePart(),
      stop || !this.#ask.privateFields.length ? null : h("div", { class: "part" }, h("h3", {}, "Sent alongside your message"), h("p", {}, `This page also passes these private fields: ${this.#ask.privateFields.join(", ")}.`)),
      stop ? null : h("div", { class: "part" },
        h("h3", {}, review.items.length ? "What its agents may do" : "Its agents ask for nothing"),
        review.items.length ? h("p", { class: "soft" }, "Untick a line to strike it. Struck lines are taken out of the copy that runs here.") : h("p", { class: "soft" }, "They can only read your message and answer it."),
        h("ul", { class: "items" }, ...review.items.map((i) => this.#itemRow(i))),
        review.items.some((i) => i.kind === "function") ? h("p", { class: "soft" }, `Lines without a note are its own functions, run on ${hostOf(review.origin)}. If one changes anything there, that site has to open its own window and ask you first.`) : null),
      h("div", { class: "part" }, this.#instructions(review)),
      h("div", { class: "part" },
        stop ? h("p", {}, "Nothing was sent.") : this.#sum,
        h("div", { class: "buttons" },
          stop ? null : h("button", { class: "do", type: "button", onclick: () => this.#sign() }, "Countersign and send"),
          h("button", { class: "dont", type: "button", onclick: () => this.#close(null) }, stop ? "Close without sending" : "Don't send"))),
    );
    this.#updateSum();
  }

  #changesPart(): HTMLElement | null {
    const c = this.#changes;
    if (!c) return null;
    if (c.same) return h("div", { class: "part" }, h("p", { class: "soft" }, `Same files as when you signed on ${when(c.signedAt)}. Lines you struck then are struck now.`));
    const lines = [...c.added.map((l) => `New: ${l}`), ...c.removed.map((l) => `Gone: ${l}`)];
    return h("div", { class: "part change" }, h("h3", {}, `Changed since you signed on ${when(c.signedAt)}`),
      h("ul", { class: "notes" }, ...(lines.length ? lines : ["What it may do is the same, but its instructions or other text changed."]).map((l) => h("li", {}, l))));
  }

  #itemRow(item: Review["items"][number]): HTMLElement {
    const box = h("input", { type: "checkbox", checked: !this.#struck.has(item.id) });
    const row = h("label", { class: `item${box.checked ? "" : " struck"}` }, box,
      h("span", { class: "name" }, h("span", { class: "text" }, item.label), item.elsewhere ? h("span", { class: "away" }, item.startsStruck ? "this site" : "another site") : null),
      item.detail ? h("span", { class: "detail" }, item.detail) : null);
    box.addEventListener("change", () => {
      if (box.checked) this.#struck.delete(item.id); else this.#struck.add(item.id);
      row.classList.toggle("struck", !box.checked);
      this.#updateSum();
    });
    return h("li", {}, row);
  }

  #instructions(review: Review): HTMLElement {
    return h("details", {}, h("summary", {}, `Read what its ${review.agents.length === 1 ? "agent is" : `${review.agents.length} agents are`} told to do`),
      ...review.agents.flatMap((a) => [h("p", {}, h("strong", {}, a.name.replace(/_/g, " ")), a.purpose ? `: ${a.purpose}` : ""), h("pre", { tabIndex: 0 }, a.instructions)]));
  }

  #sign(): void {
    this.#close({ review: this.#review!, message: this.#message, withheld: this.#details.filter((d) => this.#out.has(d)), struck: this.#struck });
  }
}

/** The smaller question for one tool server call, with exactly what would be sent. */
export function askCall(ask: CallAsk): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (yes: boolean): void => { close(); resolve(yes); };
    const title = h("h2", { id: "title", tabIndex: -1 }, ask.phase === "discover" ? `Ask ${ask.host} what tools it offers?` : `Send this to ${ask.host}?`);
    const { close } = openDialog(title.textContent!,
      h("div", { class: "sheet" },
        h("div", { class: "part" }, title, h("p", { class: "soft" }, ask.onBehalfOf ? `${ask.onBehalfOf}'s agents want to use this tool server.` : "The assistant wants to use this tool server.")),
        ask.text ? h("div", { class: "part" }, h("h3", {}, "What would be sent, in full"), h("div", { class: "message" }, ask.text)) : null,
        h("div", { class: "part" }, h("div", { class: "buttons" },
          h("button", { class: "do", type: "button", onclick: () => finish(true) }, ask.phase === "discover" ? "Ask it" : "Send this"),
          h("button", { class: "dont", type: "button", onclick: () => finish(false) }, "Don't contact")))), () => finish(false));
    title.focus();
  });
}
