import { test } from "node:test";
import assert from "node:assert/strict";
import { subscriptionEntitlement } from "./plan-access.mjs";

const now = new Date("2026-11-28T12:00:00Z");
const subscription = { stripe_price_id: "price_1UgAJMBuFp984TxnNQJI9Jn7", status: "trialing", trial_end: "2026-12-28T12:00:00Z" };
test("trial gets agreed limits while retaining the chosen plan", () => {
  const result = subscriptionEntitlement(subscription, now);
  assert.equal(result.selectedPlan, "pro");
  assert.deepEqual(result.limits, { workspaces: 5, teamMembers: 15, agents: 5, credits: 500 });
});
test("the separate trial has its own limits and no selected paid plan", () => {
  const result = subscriptionEntitlement({ ...subscription, stripe_price_id: "sandbox_free_trial" }, now);
  assert.equal(result.selectedPlan, null);
  assert.deepEqual(result.limits, { workspaces: 2, teamMembers: 5, agents: 3, credits: 200 });
  assert.equal(subscriptionEntitlement({ ...subscription, stripe_price_id: "sandbox_free_trial", status: "active" }, now), null);
});
test("active subscriptions use the selected plan", () => {
  assert.equal(subscriptionEntitlement({ ...subscription, status: "active" }, now).limits.workspaces, 7);
  assert.equal(subscriptionEntitlement({ ...subscription, status: "active", stripe_price_id: "price_1UgAMGBuFp984TxniKRD3wxh" }, now).limits.credits, 3000);
});
test("expired trials, failed subscriptions and unknown prices grant no entitlement", () => {
  for (const value of [
    { ...subscription, trial_end: "2026-11-28T12:00:00Z" },
    { ...subscription, trial_end: null },
    { ...subscription, status: "past_due" },
    { ...subscription, status: "canceled" },
    { ...subscription, stripe_price_id: "unknown" },
  ]) assert.equal(subscriptionEntitlement(value, now), null);
});

