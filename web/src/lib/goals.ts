// Pure goal helpers (tested in test/goals.test.ts).
//
// One USDC allowance to KoloVault covers ALL of a person's goals: manual deposits spend from it and every
// active autosave pulls from it. So approvals are always *raised by what this action needs*, never set
// to an exact figure that would wipe out another goal's autosave budget.

export const SHARE = 100_000_000n; // 1 share in UI units (8 decimals)
export const AUTOSAVE_PERIODS_APPROVED = 8n;

/** `label` is the chip; `every` follows an amount ("$5 weekly"); `lead` starts a sentence ("Every week Kolo takes…"). */
export const AUTOSAVE_FREQUENCIES = [
  { days: 7, label: "Weekly", every: "weekly", lead: "Every week" },
  { days: 14, label: "Every 2 weeks", every: "every 2 weeks", lead: "Every 2 weeks" },
  { days: 28, label: "Monthly (every 4 weeks)", every: "every 4 weeks", lead: "Every 4 weeks" },
] as const;

/** "weekly" / "every 2 weeks" / "every 4 weeks", for "$5 weekly". */
export function autosaveEvery(days: number): string {
  return AUTOSAVE_FREQUENCIES.find((f) => f.days === days)?.every ?? `every ${days} days`;
}

/** "NVDA" / "NVDA and AAPL" / "NVDA, AAPL and TSLA". */
function joinTickers(tickers: string[]): string {
  const t = tickers.filter(Boolean);
  if (t.length === 0) return "your stocks";
  return t.length === 1 ? t[0] : `${t.slice(0, -1).join(", ")} and ${t[t.length - 1]}`;
}

/**
 * The plain-words promise under the autosave switch. `amount` is a formatted dollar figure, or undefined while the
 * typed amount isn't valid yet.
 */
export function autosaveSentence(amount: string | undefined, days: number, tickers: string[]): string {
  const lead = AUTOSAVE_FREQUENCIES.find((f) => f.days === days)?.lead ?? `Every ${days} days`;
  return `${lead} Kolo takes ${amount ?? "the amount you choose"} of your USDC and buys ${joinTickers(tickers)}. If the market's closed or your balance is short, it waits and tells you. It never takes more than this.`;
}

export const TARGET_OPTIONS = [
  { shares: SHARE / 10n, label: "0.1" },
  { shares: SHARE / 4n, label: "0.25" },
  { shares: SHARE / 2n, label: "0.5" },
  { shares: SHARE, label: "1" },
] as const;

/** How much more this goal may take before hitting the per-goal beta cap. */
export function capRoom(perCap: bigint, usdcIn: bigint): bigint {
  return perCap > usdcIn ? perCap - usdcIn : 0n;
}

/**
 * Allowance to approve when adding `needed` USDC of spending on top of whatever is already approved.
 * The autosave part is bounded: N periods, and never more than the goal can still take under the cap.
 */
export function raisedAllowance(current: bigint, needed: bigint): bigint {
  return current + needed;
}

export function autosaveBudget(amount: bigint, room: bigint, periods: bigint = AUTOSAVE_PERIODS_APPROVED): bigint {
  const want = amount * periods;
  return want < room ? want : room;
}

/** Whole autosaves the current allowance still covers. */
export function autosavesCovered(allowance: bigint, amount: bigint): number {
  return amount === 0n ? 0 : Number(allowance / amount);
}

/** 0..1 progress toward a share target (UI units of the first basket stock). */
export function targetProgress(sharesUI: bigint, target: bigint): number {
  if (target === 0n) return 0;
  const p = Number((sharesUI * 10_000n) / target) / 10_000;
  return Math.min(1, p);
}

/**
 * USDC (6 dp) needed to buy `shares` (UI units) at an 8-dp price per raw token. Rounded up, so an estimate
 * never understates what a target needs.
 */
export function costOfShares(shares: bigint, price8: bigint, multiplierWad?: bigint): bigint {
  // raw = UI / multiplier (WAD, >= 1); value = raw * price
  const scale = 10n ** 10n;
  if (!multiplierWad) return ceilDiv(shares * price8, scale);
  return ceilDiv(shares * 10n ** 18n * price8, multiplierWad * scale);
}

function ceilDiv(a: bigint, b: bigint): bigint {
  return (a + b - 1n) / b;
}

const DAY = 86_400;

/** Lock presets ending at 20:00 UTC, all within the contract's 5-year maximum. */
export function lockPresets(now: number): { label: string; unlock: number }[] {
  const at = (days: number) => Math.floor((now + days * DAY) / DAY) * DAY + 20 * 3600;
  return [
    { label: "3 months", unlock: at(91) },
    { label: "6 months", unlock: at(182) },
    { label: "1 year", unlock: at(365) },
    { label: "2 years", unlock: at(730) },
  ];
}

/** "1 share of NVDA" / "0.25 shares of NVDA" / "NVDA + AAPL". */
export function goalTitle(tickers: string[], target: bigint): string {
  if (target > 0n && tickers[0]) {
    const n = Number(target) / Number(SHARE);
    return `${n.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${n === 1 ? "share" : "shares"} of ${tickers[0]}`;
  }
  return tickers.join(" + ") || "Goal";
}
