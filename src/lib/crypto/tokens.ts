import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const prefix = "v1.";

function keyBytes() {
  const raw = process.env.TOKEN_ENCRYPTION_KEY?.trim() ?? "";
  if (raw.length < 32) {
    return null;
  }
  return createHash("sha256").update(raw).digest();
}

export function encryptionReady() {
  return keyBytes() !== null;
}

export function encryptSecret(plain: string) {
  const key = keyBytes();
  if (!key) {
    throw new Error("TOKEN_ENCRYPTION_KEY is missing.");
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return prefix + Buffer.concat([iv, tag, ciphertext]).toString("base64url");
}

export function decryptSecret(payload: string) {
  const key = keyBytes();
  if (!key) {
    throw new Error("TOKEN_ENCRYPTION_KEY is missing.");
  }
  if (!payload.startsWith(prefix)) {
    throw new Error("Token payload is not recognized.");
  }
  const buffer = Buffer.from(payload.slice(prefix.length), "base64url");
  const iv = buffer.subarray(0, 12);
  const tag = buffer.subarray(12, 28);
  const ciphertext = buffer.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
