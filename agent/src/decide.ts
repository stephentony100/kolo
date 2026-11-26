// Pure decision logic for the keeper. No I/O, so it is unit-tested directly (test/decide.test.ts).
// Mirrors the contract's timing rules in KoloCircles.sol.

export const GRACE_PERIOD = 48 * 3600;
export const EXECUTOR_WINDOW = 6 * 3600;
export const CLOSE_DELAY = 7 * 86400;
export const STATUS = { NONE: 0, OPEN: 1, ACTIVE: 2, CLOSED: 3, CANCELLED: 4 } as const;

export type CircleSnap = { status: number; rounds: number; nextRound: number };
export type RoundSnap = { executed: boolean; finalized: boolean; pending: bigint; deadline: number };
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

/** Turn a contract revert into the reason we show users while a payout waits. */
export function waitingReason(err: string): string {
  if (/StalePrice/.test(err)) return "US market closed. Waiting for a fresh price before buying.";
  if (/OraclePaused/.test(err)) return "Coinbase paused this stock's price for a corporate action. Waiting until it clears.";
  if (/BadPrice/.test(err)) return "The price feed returned an invalid price. Waiting.";
  return err.split("\n")[0].slice(0, 160);
}

/** Split a pot across basket weights exactly like KoloBase._buyBasket (remainder to the last entry). */
export function splitPot(pot: bigint, weightsBps: number[]): bigint[] {
  let spent = 0n;
  return weightsBps.map((w, i) => {
    const part = i === weightsBps.length - 1 ? pot - spent : (pot * BigInt(w)) / 10_000n;
    spent += part;
    return part;
  });
}
