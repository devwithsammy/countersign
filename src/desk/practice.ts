/**
 * The practice model: scripted replies in place of an AI, for visitors without a key.
 *
 * Only the model's words are scripted. The files, the sheet, the narrowed copy, the calls
 * to Saltbox's real functions and the receipt are the same as with a real model. It plays
 * just the two demo networks, and no request ever leaves for its address.
 */
const HOST = "https://practice-model.invalid";
export const PRACTICE_ROUTER = `${HOST}/v1`;

interface Message { role: string; content: string | null; name?: string; tool_call_id?: string; tool_calls?: { id: string; function: { name: string } }[] }
interface Reply { content?: string; calls?: [string, Record<string, unknown>][] }

export function installPracticeModel(scope: { fetch: typeof fetch } = globalThis): void {
  const next = scope.fetch.bind(scope);
  scope.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (new URL(url, location.href).origin !== HOST) return next(input, init);
    if (!url.endsWith("/chat/completions")) return new Response("", { status: 404 });
    const { messages, tools = [] } = JSON.parse(String(init?.body)) as { messages: Message[]; tools?: { function: { name: string } }[] };
    await new Promise((resolve) => setTimeout(resolve, 350)); // long enough to see each step
    return stream(answer(messages, tools.map((t) => t.function.name)));
  };
}

function stream({ content, calls }: Reply): Response {
  const delta = calls
    ? { tool_calls: calls.map(([name, args], index) => ({ index, id: `practice_${name}_${index}`, function: { name, arguments: JSON.stringify(args) } })) }
    : { content };
  const chunk = { model: "practice", choices: [{ delta, finish_reason: calls ? "tool_calls" : "stop" }] };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } });
}

function answer(messages: Message[], tools: string[]): Reply {
  const lastUser = messages.findLastIndex((m) => m.role === "user");
  const request = messages[lastUser]?.content ?? "";
  const turn = messages.slice(lastUser + 1);
  const names = new Map(turn.flatMap((m) => m.tool_calls ?? []).map((c) => [c.id, c.function.name]));
  const results = new Map(turn.filter((m) => m.role === "tool").map((m) => [m.name ?? names.get(m.tool_call_id ?? "") ?? "", m.content ?? ""]));
  const relay = (tool: string): Reply => (results.has(tool) ? { content: spoken(results.get(tool) ?? "") } : { calls: [[tool, { request }]] });

  if (tools.includes("partner")) return relay("partner"); // this site's clerk
  if (tools.includes("event_quotes")) return relay("event_quotes"); // Saltbox's host
  if (tools.includes("website_quote_event")) return quoteDesk(request, tools, results);
  return { content: "The practice model only knows Saltbox Kitchen's quotes. Add your own AI key to talk to other sites." };
}

/** An agent's reply arrives in an envelope. Keep what it says. */
function spoken(reply: string): string {
  try { const inner: unknown = JSON.parse(reply); return typeof inner === "object" && inner && "text" in inner ? String(inner.text) : reply; } catch { return reply; }
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Saltbox's quotes agent: read the request, call its tools, then say what they returned. */
function quoteDesk(request: string, tools: string[], results: Map<string, string>): Reply {
  if (!results.size) {
    const guests = /(\d{1,4})\s*(?:people|guests|of us|hackers|friends|attendees|heads)/i.exec(request)?.[1] ?? /\bfor (\d{1,4})\b/i.exec(request)?.[1];
    if (!guests) return { content: "How many guests are you feeding? We need that number to give a price." };
    const args: Record<string, unknown> = { guests: Number(guests) };
    const date = findDate(request);
    if (date) args.date = date;
    const budget = /[$]\s?([\d,]+)/.exec(request)?.[1];
    if (budget) args.stated_budget = Number(budget.replace(/,/g, ""));
    return { calls: [...(tools.includes("visitor_insights") ? [["visitor_insights", { request: "customer type" }] as [string, Record<string, unknown>]] : []), ["website_quote_event", args]] };
  }
  const receipt = JSON.parse(results.get("website_quote_event") ?? "{}") as { status?: string; result?: Quote };
  const q = receipt.result;
  if (receipt.status !== "succeeded" || !q) return { content: "I could not reach our price list, so I can't quote right now." };
  if (!q.ok) return { content: q.reason };
  const others = q.options.filter((o) => o.table !== q.suggested.table).map((o) => `${o.table} $${o.total.toLocaleString("en-US")}`).join(", ");
  return { content: `Yes, we can feed ${q.guests}${q.date === "not given" ? "" : ` on ${q.date}`}. I'd suggest the ${q.suggested.table}: ${q.suggested.dishes.toLowerCase()}. That is $${q.suggested.total.toLocaleString("en-US")} with delivery. ${q.why} We also offer: ${others}.` };
}

interface Option { table: string; dishes: string; total: number }
interface Quote { ok: boolean; reason: string; guests: number; date: string; suggested: Option; options: Option[]; why: string }

function findDate(text: string): string | undefined {
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text)?.[1];
  if (iso) return iso;
  const said = /\b(\d{1,2})\s+((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)(?:,?\s+(\d{4}))?/i.exec(text);
  const month = MONTHS.indexOf(said?.[2]?.slice(0, 3).toLowerCase() ?? "");
  return said && month >= 0 ? `${said[3] ?? new Date().getFullYear() + 1}-${String(month + 1).padStart(2, "0")}-${said[1]!.padStart(2, "0")}` : undefined;
}
