import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Encrypts private details (a director's PAN and bank account) before they are stored: AES-256-GCM, with the key
// PAYEE_KEY in the server's environment (32 random bytes, base64). Without the key nothing is saved: better to refuse
// than to keep a PAN in plain text.
//
// Changing the key (owner, 3 Dec 2026), e.g. if it leaks or someone who knew it leaves:
//   1. Make a new key. Move the current value to PAYEE_KEY_OLD and put the new one in PAYEE_KEY; redeploy.
//      New details are sealed with the new key; both keys open what is stored.
//   2. Admin → Open projects income → "Re-seal everything with the current key".
//   3. When it reports nothing left on the old key, delete PAYEE_KEY_OLD; redeploy. Keep the new key's backup.
// Each sealed value carries the key's fingerprint, so the right key is used and the page can count what is left.

type Key = { id: string; k: Buffer };

function parse(v: string | undefined): Key | null {
  const k = v ? Buffer.from(v, "base64") : null;
  return k && k.length === 32 ? { id: createHash("sha256").update(k).digest("hex").slice(0, 8), k } : null;
}
const current = () => parse(process.env.PAYEE_KEY);
const keys = () => [current(), parse(process.env.PAYEE_KEY_OLD)].filter((x): x is Key => !!x);

export const secretBoxReady = () => current() !== null;
export const keyStatus = () => ({ current: current()?.id ?? null, old: parse(process.env.PAYEE_KEY_OLD)?.id ?? null });

// "v2:<key fingerprint>:<iv>:<tag>:<ciphertext>" (each base64 but the fingerprint). Older "v1:<iv>:<tag>:<ciphertext>"
// values carry no fingerprint: every key is tried.
export function seal(plain: string) {
  const k = current();
  if (!k) throw new Error("PAYEE_KEY is not set");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k.k, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v2", k.id, iv.toString("base64"), c.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}

function tryOpen(k: Buffer, iv: string, tag: string, body: string) {
  const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
}

export function open(sealed: string) {
  const all = keys();
  if (!all.length) throw new Error("PAYEE_KEY is not set");
  const parts = sealed.split(":");
  if (parts[0] === "v2") {
    const k = all.find((x) => x.id === parts[1]);
    if (!k) throw new Error(`sealed with key ${parts[1]}, which isn't set`);
    return tryOpen(k.k, parts[2], parts[3], parts[4]);
  }
  if (parts[0] !== "v1") throw new Error("unknown sealed format");
  for (const k of all) {
    try {
      return tryOpen(k.k, parts[1], parts[2], parts[3]);
    } catch {
      // the wrong key: try the next
    }
  }
  throw new Error("no key opens this value");
}

// True when the value isn't sealed with the current key (so it should be sealed again).
export function onOldKey(sealed: string) {
  const parts = sealed.split(":");
  return parts[0] !== "v2" || parts[1] !== current()?.id;
}
