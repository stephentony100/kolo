// Gas starter: while the paymaster is off, the executor sends a new user a few cents of ETH so their smart wallet
// can pay its own network fees. Everything here is pure (test/gas.test.ts); the onchain part is in starter.ts.
import { BaseError, ExecutionRevertedError } from "viem";

/** True only when the node says the call itself reverted. RPC trouble (a timeout, a 429) is not the recipient refusing. */
export function isRevert(err: unknown): boolean {
  return err instanceof BaseError && Boolean(err.walk((e) => e instanceof ExecutionRevertedError));
}

export type GasRules = {
  /** ETH sent per starter (wei). */
  amountWei: bigint;
  /** The user must already hold at least this much USDC (6 decimals): Kolo users, not drive-by addresses. */
  minUsdc: bigint;
  /** Only addresses holding less ETH than this get a starter (wei). */
  thresholdWei: bigint;
  /** One starter per address per this many seconds. */
  cooldownS: number;
  /** At most this many starters in any 24 hours, across everyone. */
  dailyCap: number;
  /** The executor keeps at least this much ETH for payouts and autosaves (wei). */
  reserveWei: bigint;
  /** A recipient whose transfer needs more gas than this (an expensive fallback) is refused. */
  maxGas: bigint;
};

export type GasFacts = {
  usdc: bigint;
  eth: bigint;
  /** Executor balance. Undefined for the pre-check outside the executor lock (reserve not checked yet). */
  executorWei?: bigint;
  /** Worst-case fee for the starter transaction itself (wei). */
  feeWei?: bigint;
  /** Estimated gas for the transfer; null when the recipient rejects it outright. Undefined in the pre-check. */
  gas?: bigint | null;
  lastSentAt?: number;
  sentLast24h: number;
  now: number;
};

export type GasDecision =
  | { status: "send" }
  | { status: "not_needed" }
  | { status: "not_eligible"; reason: "low_usdc" | "recently_sent" | "unsupported_wallet" }
  | { status: "unavailable"; reason: "daily_cap" | "low_reserve" };

/** Whether to send a starter. Order matters: per-address reasons first, then the limits that protect the executor. */
export function decideGasStarter(f: GasFacts, r: GasRules): GasDecision {
  if (f.eth >= r.thresholdWei) return { status: "not_needed" };
  if (f.usdc < r.minUsdc) return { status: "not_eligible", reason: "low_usdc" };
  if (f.lastSentAt !== undefined && f.now - f.lastSentAt < r.cooldownS) return { status: "not_eligible", reason: "recently_sent" };
  if (f.gas === null || (f.gas !== undefined && f.gas > r.maxGas)) return { status: "not_eligible", reason: "unsupported_wallet" };
  if (f.sentLast24h >= r.dailyCap) return { status: "unavailable", reason: "daily_cap" };
  if (f.executorWei !== undefined && f.executorWei - r.amountWei - (f.feeWei ?? 0n) < r.reserveWei) {
    return { status: "unavailable", reason: "low_reserve" };
  }
  return { status: "send" };
}

export const DAY = 86_400;
const MAX_LOG = 200;

/** Persisted in State.gas. Times are wall-clock unix seconds (a request is not tied to a tick or to chain time). */
export type GasLedger = {
  /** address (lowercase) -> when its last starter was sent */
  last: Record<string, number>;
  /** send times within the last 24h, for the daily cap */
  recent: number[];
  /** all-time totals, for /stats */
  total: number;
  totalWei: string;
  /** most recent sends, newest last, for the operator */
  log: { address: string; tx: string; wei: string; at: number }[];
};

export function emptyGas(): GasLedger {
  return { last: {}, recent: [], total: 0, totalWei: "0", log: [] };
}

/** Tolerates a missing or partial ledger (state files written before the gas starter existed). */
export function normalizeGas(g: unknown): GasLedger {
  const x = (g && typeof g === "object" ? g : {}) as Partial<GasLedger>;
  return {
    last: x.last && typeof x.last === "object" ? x.last : {},
    recent: Array.isArray(x.recent) ? x.recent.filter((t) => typeof t === "number") : [],
    total: typeof x.total === "number" ? x.total : 0,
    totalWei: typeof x.totalWei === "string" && /^\d+$/.test(x.totalWei) ? x.totalWei : "0",
    log: Array.isArray(x.log) ? x.log : [],
  };
}

export function sentLast24h(g: GasLedger, now: number): number {
  return g.recent.filter((t) => now - t < DAY).length;
}

export function lastSentAt(g: GasLedger, address: string): number | undefined {
  return g.last[address.toLowerCase()];
}

/** Records one starter and drops entries that no longer affect any rule, so the state file stays small. */
export function recordGasStarter(g: GasLedger, address: string, tx: string, wei: bigint, now: number, cooldownS: number) {
  const a = address.toLowerCase();
  g.last[a] = now;
  g.recent.push(now);
  g.total++;
  g.totalWei = (BigInt(g.totalWei) + wei).toString();
  g.log.push({ address: a, tx, wei: wei.toString(), at: now });
  if (g.log.length > MAX_LOG) g.log.splice(0, g.log.length - MAX_LOG);
  g.recent = g.recent.filter((t) => now - t < DAY);
  const keep = Math.max(cooldownS, DAY);
  for (const [k, t] of Object.entries(g.last)) if (now - t >= keep) delete g.last[k];
}

/**
 * Undoes a starter whose transaction reverted (no ETH moved), so the user isn't locked out for the whole cooldown.
 * The send time stays in `recent`: the fee was still paid, and the daily cap bounds spending.
 */
export function forgetGasStarter(g: GasLedger, address: string, tx: string) {
  const a = address.toLowerCase();
  const i = g.log.findIndex((x) => x.tx === tx && x.address === a);
  if (i < 0) return;
  const [entry] = g.log.splice(i, 1);
  if (g.last[a] === entry.at) delete g.last[a];
  g.total = Math.max(0, g.total - 1);
  const w = BigInt(g.totalWei) - BigInt(entry.wei);
  g.totalWei = (w < 0n ? 0n : w).toString();
}

/**
 * Rate-limit key for an IP. IPv6 is keyed by its /64 (one household or server usually owns a whole /64);
 * IPv4-mapped IPv6 ("::ffff:1.2.3.4") is treated as the IPv4 address.
 */
export function ipKey(ip: string): string {
  const v = ip.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  if (!v.includes(":")) return v;
  const [head, tail] = v.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined && tail !== "" ? tail.split(":") : [];
  const groups = v.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return groups.slice(0, 4).map((x) => (x || "0").replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

/** Fixed-window-per-key rate limit (e.g. requests per IP per hour). In memory: a restart resets it. */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  private limit: number;
  private windowMs: number;
  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }
  /** True if this request is allowed (and counts it). */
  hit(key: string, nowMs: number): boolean {
    const list = (this.hits.get(key) ?? []).filter((t) => nowMs - t < this.windowMs);
    const ok = list.length < this.limit;
    if (ok) list.push(nowMs);
    this.hits.set(key, list);
    if (this.hits.size > 10_000) {
      for (const [k, v] of this.hits) if (v.every((t) => nowMs - t >= this.windowMs)) this.hits.delete(k);
    }
    return ok;
  }
}
