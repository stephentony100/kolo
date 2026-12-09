import { test } from "node:test";
import assert from "node:assert/strict";
import { openRound, paidCell, roundDeadline, unpaidRounds } from "../src/lib/circles.ts";

const WEEK = 7 * 86400;
const c = { firstDeadline: 1_000_000, period: WEEK, rounds: 4 };

test("round 0 is open until its deadline, then the next one opens", () => {
  assert.equal(openRound(c, 999_999), 0);
  assert.equal(openRound(c, 1_000_000), 1);
  assert.equal(openRound(c, 1_000_000 + WEEK), 2);
  assert.equal(openRound(c, 1_000_000 + 10 * WEEK), 3);
});

test("unpaid rounds come from the paid bitmask", () => {
  assert.deepEqual(unpaidRounds(0b0000, 1), [0, 1]);
  assert.deepEqual(unpaidRounds(0b0001, 1), [1]);
  assert.deepEqual(unpaidRounds(0b0011, 1), []);
});

test("deadlines step by the period", () => {
  assert.equal(roundDeadline(c, 2), 1_000_000 + 2 * WEEK);
});

test("who's paid: paid, covered by deposit, missed, not yet, not open", () => {
  const base = { paidMask: 0b0001, open: 1, finalized: false, covered: false };
  assert.equal(paidCell({ ...base, round: 0, finalized: true }), "paid");
  assert.equal(paidCell({ ...base, round: 0, finalized: true, covered: true }), "covered");
  assert.equal(paidCell({ ...base, round: 1, finalized: true }), "missed");
  assert.equal(paidCell({ ...base, round: 1 }), "due");
  assert.equal(paidCell({ ...base, round: 2 }), "future");
  // a finished circle never shows an unpaid, unfinalized round as due
  assert.equal(paidCell({ ...base, round: 1, open: -1 }), "future");
});
