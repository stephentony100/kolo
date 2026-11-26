import { test } from "node:test";
import assert from "node:assert/strict";
import { ABANDON_DELAY, CLOSE_DELAY, GRACE_PERIOD, decideCircle, dueReminders, splitPot, stuckRound, waitingReason, type RoundSnap } from "../src/decide.ts";

const WEEK = 7 * 86400;
const D0 = 1_796_068_800; // Monday 20:00 UTC
const active = (nextRound: number, rounds = 3) => ({ status: 2, rounds, nextRound });
const rounds = (...rs: Partial<RoundSnap>[]): RoundSnap[] =>
  rs.map((r, i) => ({ executed: false, finalized: false, pending: 0n, deadline: D0 + i * WEEK, ...r }));

test("nothing to do before the first deadline", () => {
  assert.equal(decideCircle(active(0), rounds({}, {}, {}), D0 - 1), null);
});

test("execute round 0 at its deadline", () => {
  assert.deepEqual(decideCircle(active(0), rounds({ pending: 15n }, {}, {}), D0), { kind: "execute", round: 0 });
});

test("finalize waits for the 48h grace period", () => {
  const rs = rounds({ executed: true }, {}, {});
  assert.equal(decideCircle(active(1), rs, D0 + GRACE_PERIOD - 1), null);
  assert.deepEqual(decideCircle(active(1), rs, D0 + GRACE_PERIOD), { kind: "finalize", round: 0 });
});

test("finalize takes priority over executing the next round", () => {
  const rs = rounds({ executed: true }, {}, {});
  assert.deepEqual(decideCircle(active(1), rs, D0 + WEEK), { kind: "finalize", round: 0 });
});

test("next round executes only after the previous is finalized", () => {
  const rs = rounds({ executed: true, finalized: true }, { pending: 10n }, {});
  assert.deepEqual(decideCircle(active(1), rs, D0 + WEEK), { kind: "execute", round: 1 });
});

test("catch-up money on a finalized round is settled", () => {
  const rs = rounds({ executed: true, finalized: true, pending: 5n }, {}, {});
  assert.deepEqual(decideCircle(active(1), rs, D0 + 3 * 86400), { kind: "settle", round: 0 });
});

test("close after last round + grace + close delay, only with nothing pending", () => {
  const done = { executed: true, finalized: true };
  const rs = rounds(done, done, done);
  const t = D0 + 2 * WEEK + GRACE_PERIOD + CLOSE_DELAY;
  assert.equal(decideCircle(active(3), rs, t - 1), null);
  assert.deepEqual(decideCircle(active(3), rs, t), { kind: "close" });
  rs[1].pending = 5n;
  assert.deepEqual(decideCircle(active(3), rs, t), { kind: "settle", round: 1 });
});

test("non-active circles are ignored", () => {
  assert.equal(decideCircle({ status: 1, rounds: 3, nextRound: 0 }, rounds({}, {}, {}), D0 + 99 * WEEK), null);
});

test("reminders go to unpaid members within 24h of a deadline", () => {
  const rs = rounds({}, {}, {});
  const paid = (r: number, m: string) => m === "a";
  assert.deepEqual(dueReminders(active(0), rs, paid, ["a", "b"], D0 - 3600), [{ round: 0, member: "b", deadline: D0 }]);
  assert.deepEqual(dueReminders(active(0), rs, paid, ["a", "b"], D0 - 2 * 86400), []);
  assert.deepEqual(dueReminders(active(0), rs, paid, ["a", "b"], D0 + 1), []);
});

test("pot split matches the contract (remainder to last)", () => {
  assert.deepEqual(splitPot(10_000_001n, [3_333, 6_667]), [3_333_000n, 6_667_001n]);
  assert.deepEqual(splitPot(15_000_000n, [5_000, 5_000]), [7_500_000n, 7_500_000n]);
});

test("waiting reasons are human", () => {
  assert.match(waitingReason("execution reverted: StalePrice(0xabc, 123)"), /US market closed/);
  assert.match(waitingReason("OraclePaused(0x1)"), /corporate action/);
});

test("stuck: a round unfinished 14 days past its grace period (mirrors the contract)", () => {
  const rs = rounds({ pending: 15n }, {}, {});
  const t = D0 + GRACE_PERIOD + ABANDON_DELAY;
  assert.equal(stuckRound(active(0), rs, t - 1), null);
  assert.equal(stuckRound(active(0), rs, t), 0);
});

test("stuck: a late payment on an old round restarts the clock", () => {
  const late = D0 + 30 * 86400;
  const done = { executed: true, finalized: true };
  // every round paid out; a member then catches up round 0 long after its deadline
  const rs = rounds({ ...done, pending: 5n, lastPaidAt: late }, done, done);
  assert.equal(stuckRound(active(3), rs, late + 1), null);
  assert.equal(stuckRound(active(3), rs, late + ABANDON_DELAY), 0);
});

test("stuck: finished rounds and finished circles are never stuck", () => {
  const done = { executed: true, finalized: true };
  assert.equal(stuckRound(active(3), rounds(done, done, done), D0 + 999 * 86400), null);
  assert.equal(stuckRound({ status: 3, rounds: 3, nextRound: 3 }, rounds({}, {}, {}), D0 + 999 * 86400), null);
});
