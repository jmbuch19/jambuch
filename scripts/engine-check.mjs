// Fails the build if a mirrored engine file was changed by hand or is missing (see engine-sync.mjs).
// Runs before every build (package.json "prebuild"), on this PC and on Vercel.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("src/engine-mirror");
const manifest = JSON.parse(fs.readFileSync(path.join(OUT, "MANIFEST.json"), "utf8"));
const bad = [];
for (const [rel, want] of Object.entries(manifest.files)) {
  const p = path.join(OUT, rel);
  if (!fs.existsSync(p)) {
    bad.push(`missing: ${rel}`);
    continue;
  }
  // Line endings may differ after a Windows checkout; compare the text with \n.
  const text = fs.readFileSync(p).toString("utf8").replace(/\r\n/g, "\n");
  const got = createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
  if (got !== want) bad.push(`changed: ${rel}`);
}
if (bad.length) {
  console.error(`The engine mirror no longer matches engine ${manifest.engine_commit.slice(0, 7)}:\n  ${bad.join("\n  ")}\nNever edit src/engine-mirror/ by hand; run: node scripts/engine-sync.mjs`);
  process.exit(1);
}
console.log(`Engine mirror OK: ${Object.keys(manifest.files).length} files from engine ${manifest.engine_commit.slice(0, 7)}.`);
