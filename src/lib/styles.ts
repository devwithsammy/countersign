/** The sheet is a multi-part form: white to read and mark, pink to keep. Blue is the visitor's pen. */
export const STYLES = `
:host { --pen: #1b3fc4; --ink: #14171f; --soft: #4b5563; --rule: #a9bccb; --stop: #a3122a; --white: #fff; --pink: #f8cfd9; --canary: #fff0a3;
  font-family: var(--countersign-font, system-ui, sans-serif); color: var(--ink); font-size: 16px; line-height: 1.45; }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
:host { display: block; }
.sheet { background: var(--white); text-align: left; border-top: 6px solid var(--ink); }
.sheet.inline { border-top: 0; }
.receipt { background: var(--pink); }
.part { padding: 18px 24px; border-top: 1px solid var(--rule); }
.part:first-child { border-top: 0; }
.receipt .part { border-color: #d598a8; }
h2, h3, p, ul, dl, dd, table { margin: 0; }
h2 { font-size: 25px; line-height: 1.15; font-weight: 750; font-stretch: 88%; letter-spacing: -.005em; text-wrap: balance; }
h2:focus { outline: none; }
h3 { font-size: 16px; font-weight: 700; margin-bottom: 8px; }
p + p { margin-top: 8px; }
.soft { color: var(--soft); font-size: 14.5px; }
.receipt .soft { color: #5a3a44; }
.address { overflow-wrap: anywhere; font-weight: 600; }
.message { background: #f3f7fa; border: 1px solid var(--rule); padding: 12px 14px; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 17px; line-height: 1.75; }
.receipt .message { background: rgb(255 255 255 / .55); border-color: #d598a8; font-size: 15px; line-height: 1.5; }
.word { all: unset; box-sizing: border-box; cursor: pointer; border-bottom: 2px solid var(--pen); background: #e4eafd; padding: 1px 3px; margin: 0 -1px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.word:hover { background: #cdd8fb; }
.word[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: transparent; user-select: none; }
.word[aria-pressed="true"]:hover { background: #3a4050; }
.tools { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; margin-top: 10px; }
ul { list-style: none; padding: 0; }
.items li { border-top: 1px solid var(--rule); }
.items li:first-child { border-top: 0; }
.item { display: grid; grid-template-columns: 24px 1fr; gap: 2px 12px; padding: 11px 0; cursor: pointer; }
.item input { width: 20px; height: 20px; margin: 2px 0 0; accent-color: var(--pen); }
.item .name { font-weight: 650; position: relative; justify-self: start; }
.item .detail { grid-column: 2; color: var(--soft); font-size: 14.5px; }
.away { display: inline-block; margin-left: 8px; padding: 0 7px; background: var(--canary); font-size: 13.5px; font-weight: 600; white-space: nowrap; }
.item .name span.text { background: linear-gradient(var(--pen), var(--pen)) no-repeat 0 55% / 0 2.5px; transition: background-size .22s ease-out; }
.struck .name span.text { background-size: 100% 2.5px; color: var(--soft); }
.struck .away { opacity: .55; }
.notes li { padding: 5px 0 5px 22px; position: relative; }
.notes li::before { content: ""; position: absolute; left: 0; top: 11px; width: 10px; height: 10px; background: var(--canary); border: 1.5px solid var(--ink); }
.notes li.stop::before { background: var(--stop); border-color: var(--stop); }
.notes li.fact::before { background: none; border-color: var(--rule); }
.notes q { display: block; color: var(--soft); font-size: 14.5px; overflow-wrap: anywhere; }
.change { background: var(--canary); }
.sum { font-weight: 550; }
.buttons { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
button.do, button.dont, button.small { font: inherit; font-weight: 650; border-radius: 3px; cursor: pointer; padding: 11px 18px; border: 1.5px solid var(--pen); }
button.do { background: var(--pen); color: #fff; }
button.do:hover { background: #142f96; }
button.dont, button.small { background: transparent; color: var(--ink); border-color: var(--ink); }
button.dont:hover, button.small:hover { background: rgb(20 23 31 / .07); }
button.small { padding: 5px 11px; font-size: 14.5px; font-weight: 600; }
button:disabled { opacity: .45; cursor: default; }
:focus-visible { outline: 3px solid var(--pen); outline-offset: 2px; }
details summary { cursor: pointer; font-weight: 600; }
details pre { white-space: pre-wrap; overflow-wrap: anywhere; font: 14px/1.5 ui-monospace, monospace; background: #f3f7fa; padding: 12px; margin: 8px 0 14px; max-height: 260px; overflow: auto; }
.error { color: var(--stop); font-weight: 600; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; vertical-align: top; padding: 8px 12px 8px 0; border-top: 1px solid #d598a8; }
tr:first-child > * { border-top: 0; }
thead th { font-size: 14.5px; font-weight: 650; padding-top: 0; }
td.did { width: 42%; }
.no { text-decoration: line-through; text-decoration-color: var(--pen); text-decoration-thickness: 2.5px; }
.bad { color: var(--stop); font-weight: 650; }
@media (max-width: 560px) { .part { padding: 16px; } .buttons button { flex: 1 1 100%; } h2 { font-size: 22px; } }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;

/**
 * Open a dialog whose content sits in its own shadow root. The dialog element itself stays
 * in the page, so assistive tools and test tools find it like any other dialog.
 */
export function openDialog(label: string, content: HTMLElement, onCancel: () => void): { dialog: HTMLDialogElement; close: () => void } {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", label);
  dialog.style.cssText = "border:0;padding:0;margin:auto;background:none;width:min(720px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 24px);overflow:auto;box-shadow:0 0 0 200vmax rgb(20 30 45 / .5)";
  const host = document.createElement("countersign-sheet");
  shadow(host).append(content);
  dialog.append(host);
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); onCancel(); });
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, close: () => { dialog.close(); dialog.remove(); } };
}

export function shadow(host: HTMLElement): ShadowRoot {
  const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  root.replaceChildren(style);
  return root;
}
