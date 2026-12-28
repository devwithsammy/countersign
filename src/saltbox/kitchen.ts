/** Saltbox Kitchen's menus and quote rules. The page, the assistant and the bridge all use these. */
export interface Table { id: string; name: string; perGuest: number; dishes: string; vegetarian: boolean }

export const TABLES: Table[] = [
  { id: "harbour", name: "Harbour table", perGuest: 19, dishes: "Tomato and white bean stew, flatbreads, two salads, lemon cake", vegetarian: true },
  { id: "long", name: "Long table", perGuest: 24, dishes: "Roast chicken, charred greens, potatoes, a vegetarian tart, brownies", vegetarian: true },
  { id: "feast", name: "Feast", perGuest: 28, dishes: "Slow-cooked lamb, stuffed squash, four sides, cheese, two desserts", vegetarian: true },
];
export const DELIVERY = 40;
export const LEAST = 10;
export const MOST = 150;
const CLOSED_DAY = 1; // Mondays

export interface QuoteRequest { guests: number; date?: string; stated_budget?: number }

/** Price an event. A stated budget changes what is suggested first, as it does in real life. */
export function quote({ guests, date, stated_budget }: QuoteRequest) {
  if (!Number.isInteger(guests) || guests < LEAST || guests > MOST) return { ok: false, reason: `We cook for ${LEAST} to ${MOST} guests.` };
  if (date && new Date(`${date}T12:00:00Z`).getUTCDay() === CLOSED_DAY) return { ok: false, reason: "We are closed on Mondays. Pick another day." };
  const priced = TABLES.map((t) => ({ table: t.name, dishes: t.dishes, per_guest: t.perGuest, total: t.perGuest * guests + DELIVERY }));
  const affordable = stated_budget ? priced.filter((p) => p.total <= stated_budget) : [];
  const suggested = affordable.at(-1) ?? priced[0]!;
  return {
    ok: true, guests, date: date ?? "not given", delivery: DELIVERY, currency: "USD", suggested, options: priced,
    why: affordable.length ? "The fullest table that fits the budget you gave." : "Our simplest table that feeds everyone.",
  };
}
