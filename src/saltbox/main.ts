import { countersign } from "countersign";
import { startAssistant } from "../shared/assistant.ts";
import { page } from "./page.ts";

page.start();
const engine = await startAssistant("I can tell you what's on each table, price your event and hold a date.", {
  hold_date: { title: "Hold this date?", yes: "Hold the date", no: "Don't hold it" },
});
if (engine) countersign(engine);
