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
