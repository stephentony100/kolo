import { test } from "node:test";
import assert from "node:assert/strict";
import { AlertSender, evaluate, isStale, type Health } from "../src/alerts.ts";

const ETH = 10n ** 18n;
const O = { tickSeconds: 60, lowGasWei: ETH / 1000n, stuckSeconds: 3600 };
const T = 1_800_000_000_000; // wall clock ms
const healthy: Health = { startedAt: T - 600_000, lastTickAt: T - 30_000, consecutiveFailures: 0, executorWei: ETH / 100n };

test("healthy agent raises nothing", () => {
  assert.deepEqual(evaluate(healthy, {}, 1_000, T, O), []);
});

test("low gas: warning below the threshold, critical below a quarter of it", () => {
  assert.equal(evaluate({ ...healthy, executorWei: ETH / 2000n }, {}, 0, T, O)[0].level, "warning");
  assert.equal(evaluate({ ...healthy, executorWei: ETH / 10_000n }, {}, 0, T, O)[0].level, "critical");
});

test("three failed ticks in a row is critical", () => {
  assert.deepEqual(evaluate({ ...healthy, consecutiveFailures: 2 }, {}, 0, T, O), []);
  const a = evaluate({ ...healthy, consecutiveFailures: 3, lastError: "rpc down" }, {}, 0, T, O);
  assert.equal(a[0].key, "tick-failing");
  assert.match(a[0].text, /rpc down/);
});

test("stale after 5 ticks without completing", () => {
  assert.equal(isStale(healthy, T, 60), false);
  assert.equal(isStale({ ...healthy, lastTickAt: T - 301_000 }, T, 60), true);
  // before the first tick completes, measure from start
  assert.equal(isStale({ ...healthy, lastTickAt: undefined, startedAt: T - 10_000 }, T, 60), false);
});

test("only error retries are 'stuck', market waits are normal", () => {
  const waiting = {
    "circle:1:round:0": { reason: "NVDA: US market closed. Waiting for a fresh price before buying.", since: 0 },
    "circle:2:round:1": { reason: "Retrying: nonce too low", since: 0 },
  };
  const a = evaluate(healthy, waiting, 3601, T, O);
  assert.deepEqual(a.map((x) => x.key), ["stuck:circle:2:round:1"]);
  assert.deepEqual(evaluate(healthy, waiting, 3599, T, O), []);
});

test("each alert repeats at most every 6 hours", async () => {
  const s = new AlertSender(undefined, "test");
  const sent: string[] = [];
  const orig = console.log;
  console.log = (m: string) => sent.push(m);
  try {
    const a = [{ key: "low-gas", level: "warning" as const, text: "low" }];
    await s.send(a, T);
    await s.send(a, T + 3600_000);
    await s.send(a, T + 6 * 3600_000);
  } finally {
    console.log = orig;
  }
  assert.equal(sent.length, 2);
});
