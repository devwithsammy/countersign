# Put it online

The demo needs three origins, so it is three static sites on Vercel. Any static host that can set headers works too. Each site must sit at the root of its address, not in a subfolder.

Live now:

- Countersign: <https://countersign-demo-1.vercel.app/>
- Saltbox Kitchen: <https://saltbox-nu.vercel.app/>
- Crumbtrail: <https://crumbtrail-pi.vercel.app/>

## Publish a change

```shell
npm run deploy
```

It builds with the addresses in `origins.live.json`, then publishes the three folders. Don't publish `sites/` after `npm run dev`: that build points at `localhost`.

If an address changes, edit `origins.live.json` (no `/` at the end) and run the command again. The addresses are inside the built files.

## Check it

1. In each Vercel project, Deployment Protection must not cover the public address, so judges and other sites can open it.
2. Run the judges' checker from a copy of the agentic-web repository. A low-limit Otari key also tests one real model request:

   ```shell
   CONFORMANCE_OTARI_API_KEY=<key> node conformance/check_site.mjs https://countersign-demo-1.vercel.app/
   node conformance/check_site.mjs https://saltbox-nu.vercel.app/ --scripted-only
   ```

   Each has to end with `Result: PASS`.
3. Open the desk in a private window, send the demo message both ways, then try the assistant once with a real key.
