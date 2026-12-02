import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Encrypts private details (a director's PAN and bank account) before they are stored: AES-256-GCM, with the key
// PAYEE_KEY in the server's environment (32 random bytes, base64). Without the key nothing is saved: better to refuse
// than to keep a PAN in plain text.

function key() {
  const k = process.env.PAYEE_KEY ? Buffer.from(process.env.PAYEE_KEY, "base64") : null;
  return k && k.length === 32 ? k : null;
}
export const secretBoxReady = () => key() !== null;

// "v1:<iv>:<tag>:<ciphertext>", each base64.
export function seal(plain: string) {
  const k = key();
  if (!k) throw new Error("PAYEE_KEY is not set");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}

export function open(sealed: string) {
  const k = key();
  if (!k) throw new Error("PAYEE_KEY is not set");
  const [v, iv, tag, body] = sealed.split(":");
  if (v !== "v1") throw new Error("unknown sealed format");
  const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
}
