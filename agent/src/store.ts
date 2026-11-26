import fs from "node:fs";
import path from "node:path";
import { config } from "./config.ts";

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

export type State = {
  version: 1;
  /** Index is reset when the contracts change (e.g. a new local deploy). */
  contracts: string;
  lastBlock: string;
  circles: Record<string, CircleIndex>;
  goals: Record<string, GoalIndex>;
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
  lastTick?: number;
};

const FILE = () => path.join(config.dataDir, "state.json");

function empty(contracts: string): State {
  return {
    version: 1,
    contracts,
    lastBlock: (config.fromBlock - 1n).toString(),
    circles: {},
    goals: {},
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
  };
}

export function loadState(): State {
  const contracts = `${config.circles}:${config.vault}`.toLowerCase();
  try {
    const s = JSON.parse(fs.readFileSync(FILE(), "utf8")) as State;
    if (s.contracts === contracts) return s;
    // New deployment: keep push subscriptions, rebuild the index.
    return { ...empty(contracts), subscriptions: s.subscriptions ?? {} };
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
