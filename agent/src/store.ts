import fs from "node:fs";
import path from "node:path";
import { config } from "./config.ts";
import { emptyGas, normalizeGas, type GasLedger } from "./gas.ts";

export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };

export type CircleIndex = {
  id: string;
  name: string;
  organizer: string;
  members: string[];
  status: "open" | "active" | "closed" | "cancelled" | "abandoned";
  contribution: string;
  createdAt: number;
  /** Recent payouts (last 20), for the weekly recap. */
  payouts?: { round: number; usdcIn: string; outs: string[]; held: boolean; ts: number }[];
};

export type GoalIndex = { id: string; owner: string; autosave: boolean };

/** One RoundPaid event. Amounts are decimal strings (JSON has no bigint). */
export type PayoutRecord = {
  circle: string;
  round: number;
  recipient: string;
  usdcIn: string;
  outs: string[];
  held: boolean;
  tx: string;
  ts: number;
};

/** One ContributionMissed event. */
export type MissedRecord = { circle: string; round: number; member: string; coveredByDeposit: boolean };

export type State = {
  /** 2: adds payouts + missed. Older files are re-indexed on load so those lists are complete. */
  version: 2;
  /** Index is reset when the contracts change (e.g. a new local deploy). */
  contracts: string;
  lastBlock: string;
  circles: Record<string, CircleIndex>;
  goals: Record<string, GoalIndex>;
  /** Every payout, in chain order, so the web never has to scan logs for history (public RPCs cap eth_getLogs). */
  payouts: PayoutRecord[];
  /** Every missed contribution, in chain order. */
  missed: MissedRecord[];
  stats: {
    wallets: string[];
    circlesCreated: number;
    membersJoined: number;
    contributions: number;
    usdcContributed: string;
    roundsPaidOut: number;
    usdcSwapped: string;
    goalsCreated: number;
    autosavesSet: number;
    vaultDeposits: number;
    usdcSaved: string;
  };
  subscriptions: Record<string, PushSub[]>;
  /** notification dedupe keys -> unix time sent */
  sent: Record<string, number>;
  /** current "waiting" reason per job key, e.g. "circle:3:round:1" -> "US market closed..." */
  waiting: Record<string, { reason: string; since: number }>;
  /** Latest weekly recap per circle. */
  recaps?: Record<string, { text: string; ai: boolean; at: number }>;
  /** Gas starters sent by the executor (cooldowns, daily cap, totals). Not tied to the contracts: kept across redeploys. */
  gas: GasLedger;
  lastTick?: number;
};

const FILE = () => path.join(config.dataDir, "state.json");

function empty(contracts: string): State {
  return {
    version: 2,
    contracts,
    lastBlock: (config.fromBlock - 1n).toString(),
    circles: {},
    goals: {},
    payouts: [],
    missed: [],
    stats: {
      wallets: [],
      circlesCreated: 0,
      membersJoined: 0,
      contributions: 0,
      usdcContributed: "0",
      roundsPaidOut: 0,
      usdcSwapped: "0",
      goalsCreated: 0,
      autosavesSet: 0,
      vaultDeposits: 0,
      usdcSaved: "0",
    },
    subscriptions: {},
    sent: {},
    waiting: {},
    gas: emptyGas(),
  };
}

export function loadState(): State {
  const contracts = `${config.circles}:${config.vault}`.toLowerCase();
  try {
    const s = JSON.parse(fs.readFileSync(FILE(), "utf8")) as Omit<State, "version"> & { version: number };
    // Files written before the gas starter have no ledger; a missing or partial one loads as empty.
    const gas = normalizeGas(s.gas);
    // New deployment: keep push subscriptions and the gas starter ledger, rebuild the index.
    if (s.contracts !== contracts) return { ...empty(contracts), subscriptions: s.subscriptions ?? {}, gas };
    if (s.version === 2 && Array.isArray(s.payouts) && Array.isArray(s.missed)) return { ...s, gas } as State;
    // Older file, written before payouts/missed were indexed: rebuild the index from the deploy block so those lists
    // are complete. Keeps subscriptions, recaps and the sent log (so a resync never re-sends a notification).
    return { ...empty(contracts), subscriptions: s.subscriptions ?? {}, sent: s.sent ?? {}, waiting: s.waiting ?? {}, recaps: s.recaps, gas };
  } catch {
    return empty(contracts);
  }
}

/** Atomic write: temp file + rename, so a crash never leaves half a state file. */
export function saveState(s: State) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = FILE() + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(s, null, 1));
  fs.renameSync(tmp, FILE());
}

export function addBig(a: string, b: bigint): string {
  return (BigInt(a) + b).toString();
}

export function trackWallet(s: State, address: string) {
  const a = address.toLowerCase();
  if (!s.stats.wallets.includes(a)) s.stats.wallets.push(a);
}
