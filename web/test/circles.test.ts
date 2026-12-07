import { test } from "node:test";
import assert from "node:assert/strict";
import { openRound, roundDeadline, unpaidRounds } from "../src/lib/circles.ts";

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
