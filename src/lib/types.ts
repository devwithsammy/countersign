/** Plain JSON objects, as they arrive from another site. */
export type Json = Record<string, unknown>;

/** The public files of one agent network, exactly as they were read. */
export interface Files {
  /** The network's address: the site folder, then the network name. */
  url: string;
  /** The folder that holds agent-manifest.json, with no "/" at the end. */
  base: string;
  origin: string;
  name: string;
  manifestUrl: string;
  networkUrl: string;
  linksUrl: string;
  manifest: Json;
  network: Json;
  links: Record<string, string>;
  /** SHA-256 over the three files. It changes when any of them changes. */
  digest: string;
}

export type ItemKind = "function" | "address" | "mcp" | "peer" | "code" | "open-link";

/** One thing the partner's agents can do. The visitor can strike any of them. */
export interface Item {
  id: string;
  kind: ItemKind;
  /** What it is, in words a visitor reads. */
  label: string;
  /** Why it matters, or what the files do not say. */
  detail: string;
  /** Where a request would go. */
  origin: string;
  url?: string;
  /** True when the request leaves for a site other than the partner's own. */
  elsewhere: boolean;
  /** The agents that list it. */
  agents: string[];
  /** True when the sheet opens with this line already struck. */
  startsStruck: boolean;
}

export type NoteLevel = "stop" | "look" | "fact";

export interface Note {
  id: string;
  level: NoteLevel;
  text: string;
  quote?: string;
}

/** What Countersign tells the visitor about a partner, worked out from its files alone. */
export interface Review {
  url: string;
  origin: string;
  networkName: string;
  /** The publisher's own name for itself. A claim, not a fact. */
  brand: string;
  purpose: string;
  frontAgent: string;
  agents: { name: string; purpose: string; instructions: string }[];
  items: Item[];
  /** Private fields this partner's agents would pass on or send back. */
  privateFields: string[];
  notes: Note[];
  verdict: "stop" | "look" | "little";
  digest: string;
}

export type DetailKind = "email" | "phone" | "card" | "money" | "key" | "name" | "address" | "code" | "chosen";

/** A part of the outgoing message that the visitor may want to hold back. */
export interface Detail {
  start: number;
  end: number;
  kind: DetailKind;
}

/** What the visitor agreed to. The runtime is held to this and nothing else. */
export interface Terms {
  id: string;
  url: string;
  origin: string;
  networkName: string;
  brand: string;
  digest: string;
  signedAt: string;
  /** The exact text that is sent. */
  message: string;
  withheld: DetailKind[];
  agreed: Item[];
  struck: Item[];
}

export interface Contact {
  at: string;
  origin: string;
  what: string;
  outcome: "sent" | "refused" | "failed";
  count: number;
}

export interface ReceiptLine {
  itemId: string;
  label: string;
  origin: string;
  agreed: boolean;
  used: number;
}

/** What was agreed next to what happened. */
export interface Receipt {
  terms: Terms;
  finishedAt: string;
  outcome: "answered" | "failed" | "not-sent";
  answer: string;
  error?: string;
  lines: ReceiptLine[];
  contacts: Contact[];
  /** True when nothing outside the terms reached the network. */
  kept: boolean;
  modelCalls: number;
  router: string;
}

/** What was signed last time for the same network. */
export interface Remembered {
  digest: string;
  signedAt: string;
  items: { id: string; label: string }[];
  struck: string[];
}

export interface Changes {
  same: boolean;
  signedAt: string;
  added: string[];
  removed: string[];
}
