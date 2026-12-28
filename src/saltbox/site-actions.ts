import type { Actions } from "../shared/actions.ts";
import { getMenu, quoteEvent } from "./actions-shared.ts";
import { page } from "./page.ts";

export function registerActions(actions: Actions): void {
  actions.register(getMenu);
  actions.register(quoteEvent);
  actions.register({
    name: "hold_date", effect: "irreversible",
    description: "Hold a date for an event on this page. Demo only: no kitchen is told. The browser asks the visitor first.",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["date", "guests"],
      properties: { date: { type: "string", format: "date", description: "The date to hold." }, guests: { type: "integer", minimum: 10, maximum: 150, description: "How many guests." } },
    },
    execute: (args) => page.hold(args),
  });
}
