import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Encryption for stored credentials (a Claude subscription token, an API key).
// AES-256-GCM with a key from VIDEO_SERVICE_SECRET_KEY, or a 0600 file created on first use next to the database.

const KEY_FILE = process.env.VIDEO_SERVICE_KEY_FILE ?? path.resolve(import.meta.dirname, ".data", ".secret-key");

function key(): Buffer {
  if (process.env.VIDEO_SERVICE_SECRET_KEY) return crypto.createHash("sha256").update(process.env.VIDEO_SERVICE_SECRET_KEY).digest();
  try {
    return Buffer.from(fs.readFileSync(KEY_FILE, "utf8").trim(), "hex");
  } catch {
    const k = crypto.randomBytes(32);
    fs.writeFileSync(KEY_FILE, k.toString("hex"), { mode: 0o600 });
    return k;
  }
}

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(".");
}

// null when the key changed or the value is damaged: treated as "not connected".
export function decrypt(payload: string): string | null {
  try {
    const [iv, tag, data] = payload.split(".");
    const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// What a stored credential may be shown as: never the secret itself.
export const mask = (token: string) => (token.length <= 12 ? "••••" : `${token.slice(0, 7)}…${token.slice(-4)}`);
