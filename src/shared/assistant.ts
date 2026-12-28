import type { ActionItem, Engine } from "runtime/index.js";
import { h } from "../lib/dom.ts";

/** Start the runtime's chat inside #agent-app. The page keeps working when it can't start. */
export async function startAssistant(greeting: string, questions: Record<string, { title: string; yes: string; no: string }>): Promise<Engine | null> {
  const status = document.querySelector("#assistant-status")!;
  try {
    const { boot } = await import("runtime/index.js");
    const base = new URL("/", location.href).href;
    const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
    engine.onActionConfirm = (items) => confirmActions(items, questions);
    status.textContent = engine.byokKey ? "Ready." : "Add your AI key in the settings below to chat. It stays in this browser.";
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first && engine.byokKey) first.textContent = greeting;
    return engine;
  } catch (error) {
    status.textContent = "The assistant could not load. The rest of this page still works.";
    console.error(error);
    return null;
  }
}

/** Ask before an action that can't be undone, with exactly what it would do. */
function confirmActions(items: ActionItem[], questions: Record<string, { title: string; yes: string; no: string }>): Promise<boolean> {
  return new Promise((resolve) => {
    const words = (items.length === 1 && questions[items[0]!.action]) || { title: "Do this?", yes: "Yes, do it", no: "No, don't" };
    const finish = (yes: boolean): void => { dialog.close(); dialog.remove(); resolve(yes); };
    const title = h("h2", { tabIndex: -1 }, words.title);
    const dialog = h("dialog", { class: "confirm", "aria-label": words.title, oncancel: (e: Event) => { e.preventDefault(); finish(false); } },
      title,
      ...items.map((i) => h("div", {}, h("p", {}, i.description), h("dl", {}, ...Object.entries(i.arguments).flatMap(([k, v]) => [h("dt", {}, k.replace(/_/g, " ")), h("dd", {}, String(v))])))),
      h("div", { class: "row" },
        h("button", { type: "button", class: "primary", onclick: () => finish(true) }, words.yes),
        h("button", { type: "button", class: "plain", onclick: () => finish(false) }, words.no)));
    document.body.append(dialog);
    dialog.showModal();
    title.focus();
  });
}
