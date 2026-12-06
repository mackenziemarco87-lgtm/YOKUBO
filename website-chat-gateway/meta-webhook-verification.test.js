import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyMetaSignature, verifyMetaChallenge } from "./meta-webhook-verification.js";

test("accepts only a valid signature over the exact raw bytes", () => {
  const raw = Buffer.from('{"message":"test"}');
  const signature = "sha256=" + createHmac("sha256", "test-secret").update(raw).digest("hex");
  assert.equal(verifyMetaSignature(raw, signature, "test-secret"), true);
  assert.equal(verifyMetaSignature(Buffer.from('{ "message": "test" }'), signature, "test-secret"), false);
  assert.equal(verifyMetaSignature(raw, signature, "wrong-secret"), false);
  assert.equal(verifyMetaSignature(raw, "sha256=broken", "test-secret"), false);
  assert.equal(verifyMetaSignature(raw, signature, ""), false);
});

test("returns a challenge only for the configured verification token", () => {
  assert.equal(verifyMetaChallenge("subscribe", "token", "token", "123"), "123");
  assert.equal(verifyMetaChallenge("subscribe", "other", "token", "123"), null);
  assert.equal(verifyMetaChallenge("unsubscribe", "token", "token", "123"), null);
  assert.equal(verifyMetaChallenge("subscribe", "", "", "123"), null);
});

