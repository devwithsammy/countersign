# Put it online

The demo needs three origins, so it is three static sites. These steps use Vercel; any static host that can set headers works. Each site must sit at the root of its address, not in a subfolder.

1. Choose three project names on Vercel. The names in `origins.live.json` are guesses and may be taken.
2. Write your real addresses in `origins.live.json`, with no `/` at the end.
3. Build: `node scripts/build.mjs --live`
4. Publish each folder. Pick the matching project name when asked:

   ```shell
   npx vercel deploy sites/crumbtrail --prod
   npx vercel deploy sites/saltbox --prod
   npx vercel deploy sites/desk --prod
   ```

5. If Vercel gives a different address from the one you wrote, fix `origins.live.json`, then build and publish again. The addresses are inside the files.
6. Turn off Deployment Protection in each project's settings, so judges and other sites can open them.
7. Run the judges' checker from a copy of the agentic-web repository. A low-limit Otari key also tests one real model request:

   ```shell
   CONFORMANCE_OTARI_API_KEY=<key> node conformance/check_site.mjs https://<your desk address>/
   ```

   It has to end with `Result: PASS`. Run it for Saltbox too.
8. Open the desk in a private window, send the demo message both ways, then try the assistant once with a real key.
