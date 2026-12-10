// Pure parsing and checks for typed-in amounts (tested in test/amounts.test.ts).
//
// Strings go straight to bigints with viem's parseUnits: no float maths on money. Presets go through the same
// parsers as custom input, so a "$5" chip and a typed "5" produce the same raw value.

import { parseUnits } from "viem";
import { usd } from "./format";

export const USDC_DECIMALS = 6;
/** Share targets are stored in UI units of the first basket stock (8 decimals). */
export const SHARE_DECIMALS = 8;
/** Typed share targets: 4 decimal places, which is also what goal titles and progress show. */
export const SHARE_INPUT_DP = 4;
/** Dollars are typed in dollars and cents. */
export const USD_INPUT_DP = 2;
export const MIN_USD = 1_000_000n; // $1
export const MAX_SHARES = 1_000_000n * 10n ** BigInt(SHARE_DECIMALS);

type Parsed<E extends string> = { ok: true; raw: bigint } | { ok: false; error: E };

const NUMBER = /^(\d+\.?\d*|\.\d+)$/;

/** A plain positive decimal ("3", "3.5", ".5") with at most `dp` decimals, as a bigint with `decimals` places. */
function parseDecimal(input: string, dp: number, decimals: number): Parsed<"empty" | "invalid" | "precision"> {
  const s = input.trim();
  if (s === "") return { ok: false, error: "empty" };
  if (!NUMBER.test(s)) return { ok: false, error: "invalid" };
  const frac = s.includes(".") ? s.split(".")[1] : "";
  if (frac.length > dp) return { ok: false, error: "precision" };
  return { ok: true, raw: parseUnits(s.endsWith(".") ? s.slice(0, -1) : s, decimals) };
}

export type UsdError = "empty" | "invalid" | "precision" | "min" | "balance" | "cap";

/**
 * A dollar amount typed by the user ("3.50", "$4") as USDC raw units, checked against the minimum, the user's
 * balance (when known) and the room left under the per-goal cap (when known). Checks run in that order.
 */
export function checkUsd(
  input: string,
  { min = MIN_USD, balance, cap }: { min?: bigint; balance?: bigint; cap?: bigint } = {},
): Parsed<UsdError> {
  const p = parseDecimal(input.trim().replace(/^\$\s*/, ""), USD_INPUT_DP, USDC_DECIMALS);
  if (!p.ok) return p;
  if (p.raw < min) return { ok: false, error: "min" };
  if (balance !== undefined && p.raw > balance) return { ok: false, error: "balance" };
  if (cap !== undefined && p.raw > cap) return { ok: false, error: "cap" };
  return p;
}

/** What to say under a dollar input. `perCap` is the beta limit per goal; `room` is what this goal can still take. */
export function usdErrorMessage(error: UsdError, ctx: { min?: bigint; balance?: bigint; perCap?: bigint; room?: bigint } = {}): string {
  switch (error) {
    case "empty":
      return "Enter an amount.";
    case "invalid":
      return "Enter an amount in numbers, like 3.50.";
    case "precision":
      return "Use dollars and cents, like 3.50.";
    case "min":
      return `The smallest amount is ${usd(ctx.min ?? MIN_USD, { cents: false })}.`;
    case "balance":
      return `That's more than your ${usd(ctx.balance)} USDC.`;
    case "cap": {
      const limit = `During the beta a goal holds up to ${usd(ctx.perCap, { cents: false })}.`;
      return ctx.room !== undefined && ctx.perCap !== undefined && ctx.room < ctx.perCap ? `${limit} This one can take ${usd(ctx.room)} more.` : limit;
    }
  }
}

export type SharesError = "empty" | "invalid" | "precision" | "zero" | "max";

/** A share target typed by the user ("0.05", "2") in UI units (8 decimals), the unit `targetShares` is stored in. */
export function parseShares(input: string): Parsed<SharesError> {
  const p = parseDecimal(input, SHARE_INPUT_DP, SHARE_DECIMALS);
  if (!p.ok) return p;
  if (p.raw === 0n) return { ok: false, error: "zero" };
  if (p.raw > MAX_SHARES) return { ok: false, error: "max" };
  return p;
}

export function sharesErrorMessage(error: SharesError): string {
  switch (error) {
    case "empty":
      return "Enter a number of shares.";
    case "invalid":
      return "Enter a number, like 0.05 or 2.";
    case "precision":
      return `Use up to ${SHARE_INPUT_DP} decimal places.`;
    case "zero":
      return "Enter a number of shares above 0.";
    case "max":
      return "That's more shares than a goal can aim for.";
  }
}
