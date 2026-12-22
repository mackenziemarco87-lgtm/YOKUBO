import { createHmac, timingSafeEqual } from "node:crypto";

// Meta signs the exact raw request bytes. Never verify parsed and re-serialized JSON.
export function verifyMetaSignature(rawBody, signature, appSecret) {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== "string" || typeof appSecret !== "string" || !appSecret) return false;
  if (!/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  const supplied = Buffer.from(signature.slice(7), "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}

export function verifyMetaChallenge(mode, suppliedToken, configuredToken, challenge) {
  if (mode !== "subscribe" || typeof suppliedToken !== "string" || typeof configuredToken !== "string" || !configuredToken || typeof challenge !== "string" || !challenge || challenge.length > 1024) return null;
  const supplied = Buffer.from(suppliedToken, "utf8");
  const expected = Buffer.from(configuredToken, "utf8");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected) ? challenge : null;
}

