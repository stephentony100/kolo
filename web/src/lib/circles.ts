/** Pure circle maths shared by Home, the sidebar and the circle page. */

type Timing = { firstDeadline: number; period: number; rounds: number };

/** The latest round a member can pay into right now (rounds open one period before their deadline). */
export function openRound(c: Timing, now: number): number {
  if (now < c.firstDeadline) return 0;
  return Math.min(c.rounds - 1, Math.floor((now - c.firstDeadline) / c.period) + 1);
}

/** Rounds up to and including `open` that the member hasn't paid (bit r of paidMask = paid round r). */
export function unpaidRounds(paidMask: number, open: number): number[] {
  return Array.from({ length: open + 1 }, (_, r) => r).filter((r) => (paidMask & (1 << r)) === 0);
}

/** The deadline of round r. */
export function roundDeadline(c: Timing, r: number): number {
  return c.firstDeadline + r * c.period;
}

export type PaidCell = "paid" | "covered" | "missed" | "due" | "future";

/**
 * One member's box for round r in the "who's paid" grid. `covered` = their deposit paid it at the end of the grace
 * period (a ContributionMissed event with coveredByDeposit). `open` is the latest payable round, or -1 once the circle
 * is no longer running.
 */
export function paidCell(o: { paidMask: number; round: number; open: number; finalized: boolean; covered: boolean }): PaidCell {
  if ((o.paidMask & (1 << o.round)) !== 0) return o.covered ? "covered" : "paid";
  if (o.finalized) return "missed";
  return o.round <= o.open ? "due" : "future";
}
