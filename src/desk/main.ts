import { countersign, headline, receiptView, type RuntimeEngine } from "countersign";
import { h, when } from "../lib/dom.ts";
import { startAssistant } from "../shared/assistant.ts";
import { desk } from "./desk.ts";
import { receipts } from "./receipts.ts";

const list = document.querySelector("#kept")!;
function showReceipts(): void {
  const all = receipts.all();
  list.replaceChildren(...(all.length ? all.map((r) => {
    const row = h("details", {}, h("summary", {}, h("strong", {}, r.terms.brand), ` ${when(r.terms.signedAt)}. ${headline(r)}`));
    row.addEventListener("toggle", () => { if (row.open && row.children.length === 1) row.append(receiptView(r)); }, { once: true });
    return row;
  }) : [h("p", {}, "No receipts yet. Ask Saltbox Kitchen something above and the pink copy lands here.")]));
}
receipts.changed.addEventListener("change", showReceipts);
showReceipts();

document.querySelector("#copy")?.addEventListener("click", async (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  await navigator.clipboard.writeText(document.querySelector("#snippet")!.textContent!.trim());
  button.textContent = "Copied";
});

const [, engine] = await Promise.all([
  desk.start().catch((error) => { console.error(error); document.querySelector("#problem")!.textContent = "The desk could not start. Reload the page to try again."; }),
  startAssistant("Ask me what a site's agents want before you use it, or have me pass a message to a partner. You sign before anything is sent.", {
    clear_receipts: { title: "Delete every receipt?", yes: "Delete them", no: "Keep them" },
  }),
]);
if (engine) {
  countersign(engine as unknown as RuntimeEngine, { onReceipt: receipts.add });
  desk.onPartner = (address) => { engine.top.network.setLink("partner", address); };
  if (desk.partner) desk.onPartner(desk.partner);
}
document.documentElement.dataset.ready = "";
