// Pure decision logic for the keeper. No I/O, so it is unit-tested directly (test/decide.test.ts).
// Mirrors the contract's timing rules in KoloCircles.sol.
import { classifyRevert, splitPot } from "../../shared/src/pricing.ts";

export const GRACE_PERIOD = 48 * 3600;
export const EXECUTOR_WINDOW = 6 * 3600;
export const CLOSE_DELAY = 7 * 86400;
export const ABANDON_DELAY = 14 * 86400;
export const STATUS = { NONE: 0, OPEN: 1, ACTIVE: 2, CLOSED: 3, CANCELLED: 4, ABANDONED: 5 } as const;

export type CircleSnap = { status: number; rounds: number; nextRound: number };
export type RoundSnap = { executed: boolean; finalized: boolean; pending: bigint; deadline: number; lastPaidAt?: number };
export type Action =
  | { kind: "finalize"; round: number }
  | { kind: "execute"; round: number }
  | { kind: "settle"; round: number }
  | { kind: "close" };

/**
 * The single next action for a circle, or null. One action per circle per tick keeps nonces simple and
 * lets every step re-read fresh chain state. Priority: finalize the previous round, execute the due round,
 * settle catch-up payments, close.
 */
export function decideCircle(c: CircleSnap, rounds: RoundSnap[], now: number): Action | null {
  if (c.status !== STATUS.ACTIVE) return null;
  const prev = c.nextRound - 1;
  if (prev >= 0 && rounds[prev].executed && !rounds[prev].finalized && now >= rounds[prev].deadline + GRACE_PERIOD) {
    return { kind: "finalize", round: prev };
  }
  if (c.nextRound < c.rounds) {
    const r = rounds[c.nextRound];
    const prevDone = c.nextRound === 0 || rounds[c.nextRound - 1].finalized;
    if (prevDone && now >= r.deadline) return { kind: "execute", round: c.nextRound };
  }
  // Late/catch-up money for rounds already finalized goes to that round's recipient.
  for (let k = 0; k < c.nextRound; k++) {
    if (rounds[k].finalized && rounds[k].pending > 0n) return { kind: "settle", round: k };
  }
  const last = c.rounds - 1;
  if (
    c.nextRound === c.rounds &&
    rounds[last]?.finalized &&
    now >= rounds[last].deadline + GRACE_PERIOD + CLOSE_DELAY &&
    rounds.every((r) => r.pending === 0n)
  ) {
    return { kind: "close" };
  }
  return null;
}

/**
 * Mirrors KoloCircles._stuckRound: the first round unfinished for ABANDON_DELAY past when it was due, or null.
 * The agent only abandons a circle after its normal action for that circle has failed or had to wait.
 */
export function stuckRound(c: CircleSnap, rounds: RoundSnap[], now: number): number | null {
  if (c.status !== STATUS.ACTIVE) return null;
  for (let r = 0; r < c.rounds; r++) {
    const rd = rounds[r];
    if (rd.executed && rd.finalized && rd.pending === 0n) continue;
    let due = rd.deadline + GRACE_PERIOD;
    if (rd.finalized && (rd.lastPaidAt ?? 0) > due) due = rd.lastPaidAt!;
    if (now >= due + ABANDON_DELAY) return r;
  }
  return null;
}

/** Members to remind: round deadline within the next 24h and they haven't paid it. */
export function dueReminders(
  c: CircleSnap,
  rounds: RoundSnap[],
  paid: (round: number, member: string) => boolean,
  members: string[],
  now: number,
): { round: number; member: string; deadline: number }[] {
  if (c.status !== STATUS.ACTIVE) return [];
  const out: { round: number; member: string; deadline: number }[] = [];
  for (let r = 0; r < c.rounds; r++) {
    const dl = rounds[r].deadline;
    if (dl > now && dl - now <= 86400) {
      for (const m of members) if (!paid(r, m)) out.push({ round: r, member: m, deadline: dl });
    }
  }
  return out;
}

/** The reason shown to users while a payout waits (shared with the web app). */
export function waitingReason(err: string): string {
  return classifyRevert(err).reason;
}

export { splitPot };
