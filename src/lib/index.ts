/**
 * Countersign: a consent sheet for agents that visit from other websites.
 * Works with the Open Agentic Web reference runtime, without changing it.
 */
import { h } from "./dom.ts";
import type { RuntimeEngine } from "./engine.ts";
import { attach, browserStore, type Guard, type Options } from "./guard.ts";
import { headline, receiptView } from "./receipt.ts";
import { askCall, Sheet, type SheetOptions } from "./sheet.ts";
import { openDialog, shadow } from "./styles.ts";
import type { Receipt } from "./types.ts";

export * from "./types.ts";
export { findDetails, withhold, DETAIL_NAMES, WITHHELD } from "./message.ts";
export { readFiles, splitAddress, ReadError, NeedsOrigin, hostOf } from "./read.ts";
export { review } from "./review.ts";
export { sign, narrow, changesSince, remember } from "./terms.ts";
export { attach, browserStore, receiptView, headline, askCall, Sheet };
export type { Guard, Options, SheetOptions, RuntimeEngine };

export interface CountersignOptions extends Partial<Omit<Options, "ask">> {
  /** Return an element to show the sheet there. By default it opens as a dialog. */
  inside?: () => HTMLElement | null;
}

/** Attach the sheet to a running engine. With no onReceipt, receipts wait behind a small tab. */
export function countersign(engine: RuntimeEngine, options: CountersignOptions = {}): Guard {
  const { inside, onReceipt, ...rest } = options;
  return attach(engine, {
    ...rest,
    onReceipt: onReceipt ?? receiptTab(),
    ask: { partner: (ask) => new Sheet(ask, { inside: inside?.() ?? null }).open(), call: askCall },
  });
}

/** A tab in the corner of the page that opens the receipts of this visit. */
function receiptTab(): (receipt: Receipt) => void {
  const receipts: Receipt[] = [];
  let host: HTMLElement | null = null;
  return (receipt) => {
    receipts.unshift(receipt);
    host?.remove();
    host = document.createElement("countersign-tab");
    const root = shadow(host);
    const open = (): void => {
      const { close } = openDialog("Receipts", h("div", {}, ...receipts.map(receiptView),
        h("div", { class: "sheet receipt" }, h("div", { class: "part" }, h("button", { class: "dont", type: "button", onclick: () => close() }, "Close")))), () => close());
    };
    const button = h("button", { class: "small", type: "button", onclick: open }, `${headline(receipt).split(". ")[0]}. See receipt`);
    button.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483000;background:#f8cfd9;padding:10px 14px";
    root.append(button);
    document.body.append(host);
  };
}

/** <script type="module" src="countersign.js" data-countersign></script> waits for the runtime and attaches. */
function autoAttach(): void {
  const tag = document.querySelector<HTMLScriptElement>("script[data-countersign]");
  if (!tag) return;
  const ownOrigins = (tag.dataset.ownOrigins ?? "").split(/[\s,]+/).filter(Boolean);
  const started = Date.now();
  const timer = setInterval(() => {
    const engine = (window as unknown as { __nsweb?: { engine?: RuntimeEngine } }).__nsweb?.engine;
    if (engine) { clearInterval(timer); countersign(engine, { ownOrigins }); }
    else if (Date.now() - started > 120_000) { clearInterval(timer); console.warn("Countersign found no agent runtime on this page."); }
  }, 50);
}
if (typeof document !== "undefined") autoAttach();
