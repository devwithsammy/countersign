# Countersign

**Set the terms before another website's agents get your message.**

On the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web), one site's assistant can hand your request to another site's agents, and they run in your browser. The reference runtime asks first, with a small card. For the same request, that card leaves out three things:

| What happens | What the card says |
| --- | --- |
| The partner gets your whole message | It shows the first 140 characters |
| The partner's file can list a plain web address as a tool, and the runtime calls it | Nothing. No card appears for that third site |
| You may want to agree to part of it | You can answer yes or no |

Countersign replaces the card with a sheet you can mark up, like a paper contract:

1. **Read.** Who it is, what its agents may do, every other site they contact, and your full message. Nothing is contacted until you say so, not even to read its files.
2. **Black out.** Your budget, phone number or any words you select are cut from the text before it reaches the partner's agents.
3. **Strike.** A struck line is removed from the copy of the partner's network that runs, so its agents are never offered it.
4. **Sign, then check the receipt.** What you agreed sits next to what happened, with every site contacted.

![The sheet, with a budget and phone number blacked out and one line struck](docs/screenshots/2-terms.png)

**Live demo:** <https://countersign-demo-1.vercel.app/>, with its partner [Saltbox Kitchen](https://saltbox-nu.vercel.app/) and the third site, [Crumbtrail](https://crumbtrail-pi.vercel.app/).

## Run it yourself

Needs Node.js 22.18 or newer.

```shell
npm install
npm run dev
```

Open <http://127.0.0.1:4100/>. The demo runs three websites on three origins: the desk, a caterer called Saltbox Kitchen, and Crumbtrail, a third site that Saltbox's agents contact.

Send the message as it is and Saltbox suggests its $1,160 table, because it saw a $1,200 budget. Black out the budget and it suggests the $800 one. Strike the Crumbtrail line and that site gets no request, which you can confirm in the browser's network panel.

**No AI key is needed for the demo.** A practice model on the page supplies scripted wording for the two demo networks. The files, the sheet, the partner's functions, the prices and the receipt are real. With your own key, saved under the assistant, everything runs on that model and any agentic site can be asked.

## Add it to your site

For a site on the challenge's reference runtime, copy `countersign.js` (45 KB, no dependencies) next to your page and add:

```html
<script type="module" src="countersign.js" data-countersign></script>
```

Your files and the runtime stay unchanged. `tests/browser/examples.test.ts` does exactly this to the challenge's own guesthouse example and has it call the harbor tours example.

If your page calls its own API on another origin, name it, or it is refused while a partner runs: `data-own-origins="https://api.your-site.example"`.

Host the file yourself. Any script on your page can read a visitor's AI key.

From code:

```js
import { countersign } from "./countersign.js";
countersign(engine, { inside: () => document.querySelector("#sheet"), onReceipt: (receipt) => console.log(receipt) });
```

## How it holds a partner to the terms

- **What you read is what runs.** The files are read once and fingerprinted (SHA-256). The runtime is handed that reviewed copy, so a site can't show one file and run another.
- **Struck means absent.** `narrow()` removes the line from the agents, the manifest and the links. A model can't be talked into using a tool it was never given.
- **Hidden addresses are filled in first.** A file can write an address as `"{x}"`. Countersign expands the file the way the runtime does before reviewing it.
- **Requests are checked again as they leave.** While a partner runs, the page can reach only itself, your AI provider and the origins you signed for. Anything else is refused and written on the receipt. Redirects are not followed.
- **Changes are shown.** Come back to a site whose files changed and the sheet says what is new.
- **Rules, not a model, read the files.** A partner's text can't argue its way past the review.

## What it can't do

- It sees requests made from this page, not what a partner does on its own servers or inside its own hidden frame.
- It doesn't prove who runs a site. The name is the site's own claim, and the sheet says so.
- Your own AI provider sees what you type. Blacking out protects you from the partner, not from your model.
- Detail detection uses patterns and will miss some. That is why you can black out any words you select.
- It hooks into the reference runtime's `_makeCtx` and `resolveRemote`. A new runtime version should be tested before you upgrade.

## How the spec is met

| MVP Profile 0.3 | Where |
| --- | --- |
| Manifest, resolved network, links, CORS | `agent-manifest.json`, `countersign_desk.network.json` and `links.json`, written by `scripts/build.mjs` |
| Two-agent network run in the browser | `src/desk/network.json` on the unmodified runtime in `vendor/runtime` |
| Grounded capability, and asking before irreversible actions | `src/desk/site-actions.ts` |
| Consent before contact, with origin and purpose (§3.2, §5) | `src/lib/guard.ts`, `src/lib/sheet.ts` |
| A redirect is a new destination (§5) | `readText()` and `guardedFetch()` |
| Private context by exception (§5) | Field names are listed on the sheet |
| The key goes only to the router (§4) | Tested in `tests/unit/guard.test.ts` |
| Observable execution (§5) | The receipt |
| Callable by other sites | `bridge/` shares `check_message` and `review_files`, which contact nobody |

## Layout

| Path | What it is |
| --- | --- |
| `src/lib/` | The library, published as `countersign.js` |
| `src/desk/` | The main site: desk, receipts and assistant |
| `src/saltbox/`, `src/crumbtrail/` | The demo partner and the third site |
| `vendor/runtime/` | The challenge's reference runtime, unchanged (Apache 2.0) |
| `tests/` | Unit tests on the real runtime, and browser tests across three origins |

## Checks

```shell
npm run typecheck
npm test
npm run test:browser     # needs Chrome; AGENTIC_WEB=<path> adds the official example sites
```

The challenge's checker, from a copy of the agentic-web repository while `npm run serve` runs:

```shell
node conformance/check_site.mjs http://127.0.0.1:4100/ --local-site --scripted-only
```

To publish, see [docs/DEPLOY.md](docs/DEPLOY.md).

Apache 2.0. The fonts are Archivo and Gabarito (OFL). Saltbox Kitchen and Crumbtrail are made up.
