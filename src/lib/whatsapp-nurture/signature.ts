import { createHmac, timingSafeEqual } from "node:crypto";

/** Confere o header X-Webhook-Signature ("sha256=<hex>") com o secret cadastrado no AstraCalls. */
export function validAstraCallsSignature(raw: string, header: string | null, secret: string) {
  if (!header) return false;
  const received = header.replace(/^sha256=/i, "").trim().toLowerCase();
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  if (received.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(received), Buffer.from(expected));
}
