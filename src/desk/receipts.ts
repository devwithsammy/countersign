import { browserStore, type Receipt } from "countersign";

const KEY = "countersign:receipts";
const MOST = 20;

/** The receipts kept in this browser. */
export const receipts = {
  all(): Receipt[] {
    try {
      const list: unknown = JSON.parse(browserStore.get(KEY) ?? "[]");
      return Array.isArray(list) ? (list as Receipt[]).filter((r) => r?.terms?.url && Array.isArray(r.lines) && Array.isArray(r.contacts)) : [];
    } catch { return []; }
  },
  add(receipt: Receipt): void { receipts.save([receipt, ...receipts.all()].slice(0, MOST)); },
  clear(): number { const count = receipts.all().length; receipts.save([]); return count; },
  save(list: Receipt[]): void { browserStore.set(KEY, JSON.stringify(list)); receipts.changed.dispatchEvent(new Event("change")); },
  changed: new EventTarget(),
};
