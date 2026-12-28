import type { ActionDefinition } from "../shared/actions.ts";
import { DELIVERY, LEAST, MOST, quote, TABLES } from "./kitchen.ts";

export const getMenu: ActionDefinition = {
  name: "get_menu", effect: "read",
  description: "Read Saltbox Kitchen's three tables with dishes and price per guest, the delivery fee and guest limits. Call it before answering about food or prices.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  execute: () => ({ tables: TABLES, delivery: DELIVERY, currency: "USD", guests: { least: LEAST, most: MOST }, closed: "Mondays" }),
};
export const quoteEvent: ActionDefinition = {
  name: "quote_event", effect: "read",
  description: "Price an event for a number of guests. Give stated_budget only if the customer's message states one. Returns the table to suggest first and every option, or ok false with a reason. Books nothing.",
  inputSchema: {
    type: "object", additionalProperties: false, required: ["guests"],
    properties: {
      guests: { type: "integer", minimum: 1, maximum: 1000, description: "How many people to feed." },
      date: { type: "string", format: "date", description: "The event's date, YYYY-MM-DD." },
      stated_budget: { type: "number", minimum: 0, description: "The customer's budget in US dollars, only if they wrote it." },
    },
  },
  execute: quote,
};
