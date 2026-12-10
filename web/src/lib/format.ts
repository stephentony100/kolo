/** USDC (6 dp) -> "$5.00" */
export function usd(raw: bigint | number | undefined, opts: { cents?: boolean } = {}): string {
  if (raw === undefined) return "—";
  const n = Number(raw) / 1e6;
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: opts.cents === false ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** USDC (6 dp) -> "$5" when whole, "$3.50" otherwise. For amounts people chose, like "$5 weekly". */
export function usdAmount(raw: bigint): string {
  return usd(raw, { cents: raw % 1_000_000n !== 0n });
}

/** 8-dp feed price -> "$149.87" */
export function price8(raw: bigint | undefined): string {
  if (raw === undefined) return "—";
  return (Number(raw) / 1e8).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Shares from a raw B20 amount and the token's WAD multiplier. Shown to 4 dp, trimmed. */
export function shares(raw: bigint | undefined, multiplierWad: bigint | undefined, decimals = 8): string {
  if (raw === undefined) return "—";
  const ui = multiplierWad ? (raw * multiplierWad) / 10n ** 18n : raw;
  const n = Number(ui) / 10 ** decimals;
  if (n === 0) return "0";
  if (n < 0.0001) return "<0.0001";
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

/** USDC value (6 dp) of a raw stock amount at an 8-dp feed price. */
export function valueUsdc(raw: bigint, price: bigint, decimals = 8): bigint {
  return (raw * price) / 10n ** BigInt(decimals + 2);
}

export function shortAddress(a: string | undefined): string {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

export function day(ts: number | bigint): string {
  return dayFmt.format(new Date(Number(ts) * 1000));
}

export function dayTime(ts: number | bigint): string {
  const d = new Date(Number(ts) * 1000);
  return `${dayFmt.format(d)}, ${timeFmt.format(d)}`;
}

/** "in 3 days" / "2 hours ago" relative to `now` (seconds). */
export function relative(ts: number | bigint, now: number): string {
  const diff = Number(ts) - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}
