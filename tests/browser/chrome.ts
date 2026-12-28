import { existsSync } from "node:fs";

/** Chrome on this computer. Set CHROME to use another one. */
export const CHROME = process.env.CHROME ?? [
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].find(existsSync);
