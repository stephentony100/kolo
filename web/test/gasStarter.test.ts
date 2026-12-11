import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GAS_STARTER_MIN_USDC as USD1,
  GAS_STARTER_THRESHOLD_WEI as T,
  gasStarterEntry,
  gasStarterStatus,
  markAsked,
  needsGasStarter,
  phaseFromResponse,
  setGasStarterPhase,
  subscribeGasStarter,
  wasAsked,
} from "../src/lib/gasStarter.ts";

test("asks only with at least $1 of USDC and less ETH than the threshold", () => {
  assert.equal(needsGasStarter(USD1, 0n), true);
  assert.equal(needsGasStarter(USD1, T - 1n), true);
  assert.equal(needsGasStarter(USD1, T), false);
  assert.equal(needsGasStarter(USD1 - 1n, 0n), false);
});

test("agent answers map to phases", () => {
  assert.equal(phaseFromResponse(200, { status: "sent", tx: "0x1" }), "waiting");
  assert.equal(phaseFromResponse(200, { status: "pending", tx: "0x1" }), "waiting");
  assert.equal(phaseFromResponse(200, { status: "not_needed" }), "ready");
  assert.equal(phaseFromResponse(200, { status: "not_eligible", reason: "low_usdc" }), "not_eligible");
  assert.equal(phaseFromResponse(200, { status: "not_eligible", reason: "recently_sent" }), "not_eligible");
  assert.equal(phaseFromResponse(200, { status: "busy" }), "retry");
  assert.equal(phaseFromResponse(200, { status: "not_eligible", reason: "unsupported_wallet" }), "not_eligible");
  // Cap reached, switched off or executor reserve: quiet, no error-with-retry the user can't act on.
  assert.equal(phaseFromResponse(200, { status: "unavailable", reason: "daily_cap" }), "not_eligible");
  assert.equal(phaseFromResponse(200, { status: "unavailable", reason: "low_reserve" }), "not_eligible");
  assert.equal(phaseFromResponse(200, { status: "failed" }), "error");
  assert.equal(phaseFromResponse(429, { status: "rate_limited" }), "error");
  assert.equal(phaseFromResponse(404, { error: "not found" }), "error", "an agent without the endpoint");
  assert.equal(phaseFromResponse(200, null), "error");
});

test("status: off when sponsored or signed out; follows balances before asking; then the phase", () => {
  assert.equal(gasStarterStatus(false, "waiting", 0n, 0n), "idle");
  assert.equal(gasStarterStatus(true, undefined, undefined, 0n), "idle", "still loading");
  assert.equal(gasStarterStatus(true, undefined, USD1, T), "ready");
  assert.equal(gasStarterStatus(true, undefined, USD1 - 1n, 0n), "not_eligible");
  assert.equal(gasStarterStatus(true, undefined, USD1, 0n), "idle", "about to ask");
  assert.equal(gasStarterStatus(true, "requesting", USD1, 0n), "requesting");
  assert.equal(gasStarterStatus(true, "waiting", USD1, 0n), "requesting");
  assert.equal(gasStarterStatus(true, "error", USD1, 0n), "error");
  assert.equal(gasStarterStatus(true, "ready", USD1, 0n), "ready");
});

test("phase store is per address (any case) and notifies subscribers", () => {
  const A = "0xAbC0000000000000000000000000000000000001";
  let calls = 0;
  const off = subscribeGasStarter(() => calls++);
  setGasStarterPhase(A, "requesting", 5);
  assert.deepEqual(gasStarterEntry(A.toLowerCase()), { phase: "requesting", since: 5 });
  off();
  setGasStarterPhase(A, "ready", 6);
  assert.equal(calls, 1);
  assert.equal(gasStarterEntry(A)?.phase, "ready");
});

test("once per session per address, even without sessionStorage", () => {
  const A = "0xabc0000000000000000000000000000000000002";
  assert.equal(wasAsked(A), false);
  markAsked(A.toUpperCase().replace("0X", "0x"));
  assert.equal(wasAsked(A), true);
  assert.equal(wasAsked("0xabc0000000000000000000000000000000000003"), false);
});
