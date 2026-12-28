import { h, plural, when } from "./dom.ts";
import { DETAIL_NAMES } from "./message.ts";
import { hostOf } from "./read.ts";
import { shadow } from "./styles.ts";
import type { Contact, Receipt } from "./types.ts";

const OUTCOMES: Record<Contact["outcome"], string> = { sent: "", refused: "Refused, never sent", failed: "Tried, no usable answer" };

/** One plain sentence on how the run compared with the terms. */
export function headline(receipt: Receipt): string {
  const refused = receipt.contacts.filter((c) => c.outcome === "refused").length;
  const struck = receipt.terms.struck.length;
  if (!receipt.kept) return "Something went outside the terms. See the lines below.";
  if (refused) return `The terms held. ${plural(refused, "request")} outside them ${refused === 1 ? "was" : "were"} refused.`;
  return struck ? `The terms held. ${struck === 1 ? "The line you struck was" : `The ${struck} lines you struck were`} never offered to its agents.` : "The terms held. Nothing outside them was contacted.";
}

/** The pink copy: what was agreed, next to what happened. */
export function receiptView(receipt: Receipt): HTMLElement {
  const host = document.createElement("countersign-receipt");
  const { terms } = receipt;
  const root = shadow(host);
  const save = (): void => {
    const link = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" })), download: `countersign-${terms.networkName}-${terms.signedAt.slice(0, 10)}.json` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  root.append(h("div", { class: "sheet receipt", role: "group", "aria-label": `Receipt for ${terms.brand}` },
    h("div", { class: "part" },
      h("h2", { tabIndex: -1 }, headline(receipt)),
      h("p", { class: "soft" }, `${terms.brand}, ${hostOf(terms.origin)}. Signed ${when(terms.signedAt)}.`),
      receipt.error ? h("p", { class: "error" }, `The run stopped: ${receipt.error}`) : null),
    h("div", { class: "part" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "You agreed"), h("th", { scope: "col" }, "What happened"))),
      h("tbody", {},
        h("tr", {}, h("td", {}, "Send your message"), h("td", { class: "did" }, terms.withheld.length
          ? `Sent without your ${new Intl.ListFormat("en").format(terms.withheld.map((k) => DETAIL_NAMES[k]))}` : "Sent in full")),
        ...receipt.lines.map((l) => h("tr", {}, h("td", {}, h("span", { class: l.agreed ? "" : "no" }, l.label)),
          h("td", { class: `did${!l.agreed && l.used ? " bad" : ""}` }, l.agreed ? (l.used ? `Did it ${l.used === 1 ? "once" : `${l.used} times`}` : "Didn't need it") : l.used ? "Happened anyway" : "Not offered, not contacted")))))),
    h("div", { class: "part" }, h("h3", {}, "Every site contacted for this"),
      h("table", {}, h("tbody", {},
        ...receipt.contacts.map((c) => h("tr", {}, h("td", {}, h("span", { class: "address" }, hostOf(c.origin))),
          h("td", { class: `did${c.outcome === "refused" ? " bad" : ""}` }, c.outcome === "refused" ? `${OUTCOMES.refused}: ${c.what}` : [c.what, c.count > 1 ? ` (${c.count} times)` : "", OUTCOMES[c.outcome] ? `. ${OUTCOMES[c.outcome]}` : ""].join("")))),
        // An address ending in .invalid can't exist, so that model answers on the page itself.
        receipt.modelCalls && !receipt.router.endsWith(".invalid") ? h("tr", {}, h("td", {}, h("span", { class: "address" }, receipt.router)), h("td", { class: "did" }, `Your AI model, asked ${receipt.modelCalls === 1 ? "once" : `${receipt.modelCalls} times`}`)) : null))),
    h("div", { class: "part" },
      h("details", {}, h("summary", {}, "The exact words sent"), h("div", { class: "message" }, terms.message)),
      h("p", { class: "soft" }, `File fingerprint ${terms.digest.slice(0, 16)}. This covers requests made from this page. What ${hostOf(terms.origin)} does on its own servers can't be seen from here.`),
      h("div", { class: "buttons" }, h("button", { class: "small", type: "button", onclick: save }, "Save the receipt")))));
  return host;
}
