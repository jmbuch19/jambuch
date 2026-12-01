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

const git = (...args) => execFileSync("git", ["-C", ENGINE, ...args], { encoding: "utf8" }).trim();

// The list is the engine's own: MIRROR in engine/mirror.test.mjs (home PC, 1 Dec 2026: "use MIRROR exactly"). It is
// read as text, because loading that file would run the engine's tests here.
const testFile = fs.readFileSync(path.join(ENGINE, "engine/mirror.test.mjs"), "utf8");
const listText = testFile.match(/export const MIRROR\s*=\s*\[([\s\S]*?)\];/)?.[1];
if (!listText) {
  console.error("Could not find MIRROR in engine/mirror.test.mjs; ask the home PC.");
  process.exit(1);
}
export const FILES = [...listText.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);

// The engine proves its own mirror first: purity (only each other, no node:, packages, process, require) and fresh
// generated copies. Nothing is copied if its test fails.
try {
  execFileSync(process.execPath, ["--test", "engine/mirror.test.mjs"], { cwd: ENGINE, stdio: "pipe" });
} catch (e) {
  console.error("The engine's mirror test fails (npm run test:mirror in the engine); nothing copied.\n" + String(e.stdout ?? e.message).slice(-2000));
  process.exit(1);
}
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

// Files no longer on the engine's list leave the mirror.
const keep = new Set(FILES);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
for (const f of walk(OUT)) {
  const rel = path.relative(OUT, f).split(path.sep).join("/");
  if (rel !== "MANIFEST.json" && !keep.has(rel)) {
    fs.rmSync(f);
    console.log(`Removed from the mirror (not on the engine's list): ${rel}`);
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
