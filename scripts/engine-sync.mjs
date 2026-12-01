// Mirrors the engine's shareable files into the website, unchanged (owner, 1 Dec 2026: "We must have
// identical/mirror image engine in our webcodebase"). The engine (jambuch-audio-pilot) is the source;
// docs/saathi-parity.md in it lists what StudioSaathi must offer. Never edit src/engine-mirror/ by
// hand: run this after `git pull` in the engine repo, then commit. scripts/engine-check.mjs (run
// before every build) fails if a mirrored file no longer matches the manifest.
//
// Usage: node scripts/engine-sync.mjs [path-to-jambuch-audio-pilot]

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENGINE = path.resolve(process.argv[2] ?? "D:/jambuch.in/jambuch-audio-pilot");
const OUT = path.resolve("src/engine-mirror");

// Only plain files with no Node-only imports, so they run in the website as they are.
export const FILES = [
  "engine/genres.mjs",
  "engine/saathi.mjs",
  "engine/moods.mjs",
  "engine/order/saathi-judgment.schema.json",
  "engine/order/genre.schema.json",
  "engine/order/intake.schema.json",
  "engine/order/labels.json",
  "engine/order/prompts/genre-assess.md",
  "docs/agent/card-result.schema.json",
  "docs/agent/feedback-report.schema.json",
  "docs/pricing-calibration.json",
  "docs/saathi-parity.md",
];

const git = (...args) => execFileSync("git", ["-C", ENGINE, ...args], { encoding: "utf8" }).trim();
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

// The manifest records a commit, so the mirrored files must be exactly that commit's files.
const dirty = git("status", "--porcelain", "--", ...FILES);
if (dirty) {
  console.error("The engine has uncommitted changes in mirrored files; commit or stash them first:\n" + dirty);
  process.exit(1);
}

const commit = git("rev-parse", "HEAD");
const files = {};
for (const rel of FILES) {
  const src = path.join(ENGINE, rel);
  if (!fs.existsSync(src)) {
    console.error(`Missing in the engine: ${rel}`);
    process.exit(1);
  }
  // Stored with \n line endings, whatever this PC's checkout used, so the fingerprint is stable.
  const buf = Buffer.from(fs.readFileSync(src).toString("utf8").replace(/\r\n/g, "\n"), "utf8");
  const dest = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  files[rel] = sha(buf);
}

// Pure-file rule: a mirrored .mjs may import only other mirrored files.
for (const rel of FILES.filter((f) => f.endsWith(".mjs"))) {
  const text = fs.readFileSync(path.join(OUT, rel), "utf8");
  for (const m of text.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm)) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
    if (!m[1].startsWith(".") || !FILES.includes(target)) {
      console.error(`${rel} imports "${m[1]}", which is not a mirrored engine file. Ask the home PC to keep it pure.`);
      process.exit(1);
    }
  }
}

const manifest = {
  note: "Copied unchanged from the engine by scripts/engine-sync.mjs. Do not edit; run the sync instead.",
  engine_repo: "jmbuch19/jambuch-audio-pilot",
  engine_commit: commit,
  engine_commit_subject: git("log", "-1", "--format=%s", commit),
  synced_at: new Date().toISOString(),
  files,
};
fs.writeFileSync(path.join(OUT, "MANIFEST.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Mirrored ${FILES.length} files from engine ${commit.slice(0, 7)} into src/engine-mirror/.`);
