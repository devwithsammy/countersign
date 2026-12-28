// Builds with the addresses in origins.live.json, then publishes the three sites to Vercel.
// The partner sites go first, so the desk never points at an old copy of them.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const run = (command) => {
  console.log(`\n> ${command}`);
  const { status } = spawnSync(command, { stdio: "inherit", shell: true });
  if (status !== 0) { console.error("\nStopped. Fix the problem above and run this again."); process.exit(1); }
};

run("node scripts/build.mjs --live");
for (const name of ["crumbtrail", "saltbox", "desk"]) {
  // A folder that is already linked to its project needs no questions.
  run(`npx vercel deploy sites/${name} --prod${existsSync(`sites/${name}/.vercel/project.json`) ? " --yes" : ""}`);
}
console.log("\nPublished. sites/ now holds the live build; npm run dev rebuilds it for this computer.");
