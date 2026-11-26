import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SHARE,
  autosaveBudget,
  autosavesCovered,
  capRoom,
  costOfShares,
  goalTitle,
  lockPresets,
  raisedAllowance,
  targetProgress,
} from "../src/lib/goals.ts";

const USD = 1_000_000n;

test("allowance is raised, never overwritten (other goals' autosave budget survives)", () => {
  // 30 USDC already approved for another goal's autosave; a $5 manual deposit must leave it intact
  assert.equal(raisedAllowance(30n * USD, 5n * USD), 35n * USD);
});

test("autosave budget is N periods, bounded by room under the cap", () => {
  assert.equal(autosaveBudget(5n * USD, 50n * USD), 40n * USD);
  assert.equal(autosaveBudget(5n * USD, 12n * USD), 12n * USD);
  assert.equal(autosaveBudget(5n * USD, 0n), 0n);
});

test("cap room", () => {
  assert.equal(capRoom(50n * USD, 45n * USD), 5n * USD);
  assert.equal(capRoom(50n * USD, 60n * USD), 0n);
});

test("autosaves covered by an allowance", () => {
  assert.equal(autosavesCovered(12n * USD, 5n * USD), 2);
  assert.equal(autosavesCovered(12n * USD, 0n), 0);
});

test("target progress caps at 100%", () => {
  assert.equal(targetProgress(SHARE / 4n, SHARE), 0.25);
  assert.equal(targetProgress(2n * SHARE, SHARE), 1);
  assert.equal(targetProgress(SHARE, 0n), 0);
});

test("cost of shares accounts for the dividend multiplier", () => {
  const price = 150n * 100_000_000n; // $150, 8 dp
  assert.equal(costOfShares(SHARE, price), 150n * USD);
  // multiplier 1.5: one UI share is 2/3 of a raw token
  assert.equal(costOfShares(SHARE, price, 15n * 10n ** 17n), 100n * USD);
});

test("lock presets are in the future, end 20:00 UTC, and stay under 5 years", () => {
  const now = 1_796_068_800;
  for (const p of lockPresets(now)) {
    assert.ok(p.unlock > now);
    assert.ok(p.unlock <= now + 5 * 365 * 86_400);
    assert.equal(p.unlock % 86_400, 20 * 3600);
  }
});

test("goal titles", () => {
  assert.equal(goalTitle(["NVDA"], SHARE), "1 share of NVDA");
  assert.equal(goalTitle(["NVDA", "AAPL"], SHARE / 4n), "0.25 shares of NVDA");
  assert.equal(goalTitle(["NVDA", "AAPL"], 0n), "NVDA + AAPL");
});
