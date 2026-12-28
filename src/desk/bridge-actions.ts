import type { Actions } from "../shared/actions.ts";
import { checkMessage, reviewFiles } from "./actions-shared.ts";

/** What agents on other sites can ask for. Both work on text they pass in and contact nobody. */
export function registerActions(actions: Actions): void {
  for (const action of [checkMessage, reviewFiles]) actions.register({ ...action, availability: "bridge", callerOrigins: ["*"] });
}
