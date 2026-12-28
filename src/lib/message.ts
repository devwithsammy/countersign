import type { Detail, DetailKind } from "./types.ts";

export const WITHHELD = "[withheld]";

export const DETAIL_NAMES: Record<DetailKind, string> = {
  email: "email address", phone: "phone number", card: "card number", money: "amount of money", key: "secret key",
  name: "name", address: "street address", code: "booking or order code", chosen: "part you chose",
};

const RULES: { kind: DetailKind; pattern: RegExp; group?: number; accept?: (text: string) => boolean }[] = [
  { kind: "key", pattern: /\b(?:sk|pk|otk|ghp|gsk|hf|xai|AIza)[-_A-Za-z0-9]{16,}\b/g },
  { kind: "email", pattern: /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[A-Za-z]{2,}/g },
  { kind: "card", pattern: /\b\d(?:[ -]?\d){12,18}\b/g, accept: luhn },
  { kind: "money", pattern: /(?:(?:US|A|C)?[$€£¥₦₹]|\b(?:USD|EUR|GBP|NGN|INR)\s?)\s?\d(?:[\d.,]*\d)?(?:\s?(?:k|m|million|thousand)\b)?|\b\d[\d.,]*\s?(?:dollars|euros|pounds|naira|USD|EUR|GBP|NGN)\b/gi },
  { kind: "phone", pattern: /(?<![\w.])\+?\(?\d[\d\s().-]{7,17}\d(?!\w)/g, accept: (t) => { const d = t.replace(/\D/g, ""); return d.length >= 9 && d.length <= 15 && !/^\d{4}-\d{2}-\d{2}/.test(t); } },
  { kind: "address", pattern: /\b\d{1,5}\s+(?:[A-Z][\w'-]+\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Close|Way|Crescent|Boulevard|Blvd|Court|Ct)\b\.?/g },
  { kind: "name", pattern: /\b(?:[Mm]y name is|[Tt]his is|I am|I'm|[Aa]sk for|[Cc]ontact|[Rr]each me,)\s+((?:[A-Z][\p{L}'-]+)(?:\s+[A-Z][\p{L}'-]+){0,2})/gu, group: 1 },
  { kind: "code", pattern: /\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9][A-Z0-9-]{4,14}\b/g },
];

function luhn(text: string): boolean {
  const digits = text.replace(/\D/g, "").split("").reverse().map(Number);
  const sum = digits.reduce((total, d, i) => total + (i % 2 ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : d), 0);
  return digits.length >= 13 && sum % 10 === 0;
}

/** Find parts of a message the visitor may want to hold back. Runs here; sends nothing. */
export function findDetails(message: string): Detail[] {
  const found: Detail[] = [];
  for (const { kind, pattern, group, accept } of RULES) {
    for (const match of message.matchAll(pattern)) {
      const text = match[group ?? 0] ?? "";
      const start = match.index + (group ? match[0].lastIndexOf(text) : 0);
      const end = start + text.trimEnd().length;
      if (accept && !accept(text)) continue;
      if (found.some((d) => start < d.end && end > d.start)) continue; // earlier rules win
      found.push({ start, end, kind });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** The message with the chosen parts taken out. The original words are gone, not hidden. */
export function withhold(message: string, details: readonly Detail[]): string {
  let out = "";
  let at = 0;
  for (const { start, end } of [...details].sort((a, b) => a.start - b.start)) {
    if (start >= at) out += message.slice(at, start) + WITHHELD;
    at = Math.max(at, end);
  }
  return out + message.slice(at);
}
