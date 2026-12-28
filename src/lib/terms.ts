import { isObject } from "./read.ts";
import { classify, refsOf } from "./review.ts";
import { withhold } from "./message.ts";
import type { Changes, Detail, Files, Json, Remembered, Review, Terms } from "./types.ts";

/** Turn the visitor's marks on the sheet into terms. */
export function sign(review: Review, choice: { message: string; withheld: readonly Detail[]; struck: ReadonlySet<string> }): Terms {
  return {
    id: crypto.randomUUID(), url: review.url, origin: review.origin, networkName: review.networkName, brand: review.brand,
    digest: review.digest, signedAt: new Date().toISOString(),
    message: withhold(choice.message, choice.withheld),
    withheld: [...new Set(choice.withheld.map((d) => d.kind))],
    agreed: review.items.filter((i) => !choice.struck.has(i.id)),
    struck: review.items.filter((i) => choice.struck.has(i.id)),
  };
}

/**
 * Make the copy of the partner's files that the runtime will run. Struck lines are taken
 * out of it, so the partner's agents are never offered them.
 */
export function narrow(files: Files, terms: Terms, pageUrl: string): { manifest: Json; network: Json; links: Json } {
  if (files.digest !== terms.digest) throw new Error("These are not the files you signed for, so nothing ran.");
  const agreed = new Set(terms.agreed.map((i) => i.id));
  const keeps = (ref: unknown): boolean => {
    const { itemId } = classify(files, ref, pageUrl);
    return itemId === null || agreed.has(itemId);
  };
  const tools = (Array.isArray(files.network.tools) ? files.network.tools : []).filter(isObject)
    .filter((tool) => (tool.class || tool.toolbox ? keeps(tool.name) : true))
    .map((tool) => {
      const copy: Json = { ...tool };
      if (Array.isArray(tool.tools)) copy.tools = tool.tools.filter(keeps);
      if (isObject(tool.args) && Array.isArray(tool.args.tools)) copy.args = { ...tool.args, tools: tool.args.tools.filter(keeps) };
      return copy;
    });
  // The front agent named in the manifest goes first, where the runtime looks for it.
  const entry = (files.manifest.networks as unknown[]).filter(isObject).find((n) => n.name === files.name);
  tools.sort((a, b) => Number(b.name === entry?.front_man) - Number(a.name === entry?.front_man));

  const used = new Set(tools.flatMap(refsOf).filter((r): r is string => typeof r === "string"));
  const links = Object.fromEntries(Object.entries(files.links).filter(([name]) => used.has(name)));
  const network: Json = { ...files.network, tools, links };
  if (isObject(files.network.link_slots)) {
    network.link_slots = Object.fromEntries(Object.entries(files.network.link_slots).filter(([name]) => used.has(name)));
  }

  const manifest: Json = { ...files.manifest };
  const functions = terms.agreed.filter((i) => i.kind === "function").map((i) => i.id.slice("function:".length));
  if (isObject(files.manifest.actions)) {
    if (functions.length) manifest.actions = { ...files.manifest.actions, agentTools: functions };
    else delete manifest.actions; // with none agreed, the partner's action page is never loaded
  }
  if (!terms.agreed.some((i) => i.kind === "code")) delete manifest.coded_tools;
  return { manifest, network, links: { version: 1, networks: { [files.name]: links } } };
}

export function remember(review: Review, terms: Terms): Remembered {
  return { digest: terms.digest, signedAt: terms.signedAt, items: review.items.map(({ id, label }) => ({ id, label })), struck: terms.struck.map((i) => i.id) };
}

/** Compare a partner's files with the ones signed last time. */
export function changesSince(review: Review, last: Remembered): Changes {
  const now = new Set(review.items.map((i) => i.id));
  const before = new Set(last.items.map((i) => i.id));
  return {
    same: review.digest === last.digest, signedAt: last.signedAt,
    added: review.items.filter((i) => !before.has(i.id)).map((i) => i.label),
    removed: last.items.filter((i) => !now.has(i.id)).map((i) => i.label),
  };
}
