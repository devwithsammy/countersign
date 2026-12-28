import { headline, hostOf, splitAddress } from "countersign";
import type { Actions } from "../shared/actions.ts";
import { checkMessage, summarize } from "./actions-shared.ts";
import { desk } from "./desk.ts";
import { receipts } from "./receipts.ts";

const none = { type: "object", properties: {}, additionalProperties: false };

export function registerActions(actions: Actions): void {
  actions.register(checkMessage);
  actions.register({
    name: "read_terms", effect: "read",
    description: "Read another agent network's public files and list what its agents may do and which sites they contact. The browser asks the visitor before contacting a site for the first time. Sends no message to it.",
    inputSchema: { type: "object", additionalProperties: false, required: ["address"], properties: { address: { type: "string", maxLength: 500, description: "The network's address, such as https://site.example/network_name." } } },
    execute: async ({ address }: { address: string }) => {
      try {
        const { url, origin } = splitAddress(address);
        if (!(await desk.mayRead(url))) return { ok: false, reason: "The visitor did not want that site contacted." };
        return summarize((await desk.guard.read(url, new Set([origin]))).review);
      } catch (error) { return { ok: false, reason: String((error as Error).message) }; }
    },
  });
  actions.register({
    name: "list_receipts", effect: "read", inputSchema: none,
    description: "List the receipts kept in this browser: who was asked, what was agreed, struck and used, and whether the terms held.",
    execute: () => ({
      receipts: receipts.all().slice(0, 10).map((r) => ({
        partner: r.terms.brand, host: hostOf(r.terms.origin), signed_at: r.terms.signedAt, result: headline(r),
        used: r.lines.filter((l) => l.used).map((l) => l.label), struck: r.terms.struck.map((i) => i.label), withheld: r.terms.withheld,
        contacted: [...new Set(r.contacts.filter((c) => c.outcome === "sent").map((c) => hostOf(c.origin)))],
      })),
    }),
  });
  actions.register({
    name: "clear_receipts", effect: "irreversible", inputSchema: none,
    description: "Delete every receipt kept in this browser. They can't be brought back.",
    execute: () => ({ ok: true, deleted: receipts.clear() }),
  });
}
