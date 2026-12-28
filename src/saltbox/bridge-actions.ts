import type { Actions } from "../shared/actions.ts";
import { getMenu, quoteEvent } from "./actions-shared.ts";

/** What Saltbox shares with agents on other sites: two reads that show what the page shows. */
export function registerActions(actions: Actions): void {
  for (const action of [getMenu, quoteEvent]) actions.register({ ...action, availability: "bridge", callerOrigins: ["*"] });
}
