import { DETAIL_NAMES, findDetails, readFiles, review, type Review } from "countersign";
import type { ActionDefinition } from "../shared/actions.ts";

/** A review as an agent may see it: what the partner asks for, never its raw instructions. */
export function summarize(r: Review) {
  return {
    ok: true, network: r.url, name_it_gives_itself: r.brand, purpose_it_states: r.purpose,
    result: { stop: "should not be signed", look: "has lines to look at first", little: "asks for little" }[r.verdict],
    may_do: r.items.map((i) => ({ line: i.label, contacts: i.origin, another_site: i.elsewhere })),
    look_at: r.notes.filter((n) => n.level !== "fact").map((n) => n.text), agents: r.agents.length,
    limit: "Worked out from public files by fixed rules. It does not prove who runs the site.",
  };
}

export const checkMessage: ActionDefinition = {
  name: "check_message", effect: "read",
  description: "Find private details in a message before it goes to another site: names, contact details, amounts, codes and keys. Returns the kinds and how many, never the details. Sends nothing.",
  inputSchema: { type: "object", additionalProperties: false, required: ["message"], properties: { message: { type: "string", maxLength: 8000, description: "The message to check." } } },
  execute: ({ message }: { message: string }) => {
    const counts: Record<string, number> = {};
    for (const d of findDetails(message)) counts[DETAIL_NAMES[d.kind]] = (counts[DETAIL_NAMES[d.kind]] ?? 0) + 1;
    return { ok: true, found: counts, limit: "Pattern rules. They can miss details written in unusual ways." };
  },
};

export const reviewFiles: ActionDefinition = {
  name: "review_files", effect: "read",
  description: "Review an agent network from its two public files, passed in as text: what its agents may do, which other sites they contact and what to look at. Contacts nobody.",
  inputSchema: {
    type: "object", additionalProperties: false, required: ["address", "manifest", "network"],
    properties: {
      address: { type: "string", maxLength: 500, description: "The network's address, such as https://site.example/network_name." },
      manifest: { type: "string", maxLength: 20000, description: "The text of its agent-manifest.json." },
      network: { type: "string", maxLength: 40000, description: "The text of its network file." },
    },
  },
  execute: async ({ address, manifest, network }: { address: string; manifest: string; network: string }) => {
    try {
      const given = async (url: RequestInfo | URL): Promise<Response> =>
        String(url).endsWith("/agent-manifest.json") ? new Response(manifest) : String(url).endsWith("/links.json") ? new Response("", { status: 404 }) : new Response(network);
      const everywhere = { has: () => true } as unknown as ReadonlySet<string>; // nothing is fetched
      return summarize(review(await readFiles(address, { fetch: given as typeof fetch, allowed: everywhere }), location.href));
    } catch (error) { return { ok: false, reason: String((error as Error).message) }; }
  },
};
