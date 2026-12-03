import { createHmac, timingSafeEqual } from "node:crypto";

export function metaSignatureValid(appSecret: string, rawBody: string, header: string | null) {
  if (!appSecret || !header?.startsWith("sha256=")) {
    return false;
  }
  const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const received = header.slice("sha256=".length);
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  return left.length === right.length && timingSafeEqual(left, right);
}
