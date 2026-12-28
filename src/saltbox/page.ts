import { h } from "../lib/dom.ts";
import { quote, TABLES } from "./kitchen.ts";

/** The Saltbox page: its quote form and the date the visitor holds. */
export const page = {
  hold({ date, guests }: { date: string; guests: number }) {
    const priced = quote({ guests, date });
    if (!priced.ok) return priced;
    document.querySelector("#held")!.textContent = `Held in this demo: ${date}, ${guests} guests. No real kitchen was told.`;
    return { ok: true, date, guests, note: "Demo hold. It ends when the page closes." };
  },
  start() {
    document.querySelector("#tables")!.append(...TABLES.map((t) => h("li", {}, h("h3", {}, t.name), h("p", {}, t.dishes), h("p", { class: "price" }, `$${t.perGuest} a guest`))));
    const form = document.querySelector<HTMLFormElement>("#quote")!;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const result = quote({ guests: Number(data.get("guests")), date: String(data.get("date") || "") || undefined } as Parameters<typeof quote>[0]);
      document.querySelector("#result")!.textContent = result.ok && "options" in result ? result.options!.map((o) => `${o.table}: $${o.total}`).join(". ") + ", delivery included." : String(result.reason);
    });
  },
};
