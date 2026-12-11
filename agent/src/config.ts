import fs from "node:fs";
import type { Address, Hex } from "viem";
import { BUILDER_CODE } from "../../shared/src/addresses.ts";
import { parseOrigins } from "./cors.ts";

/** Minimal .env loader (no dependency). Real env vars win over the file. " # ..." starts a comment (.env.example style). */
function loadEnvFile(path: URL) {
  if (!fs.existsSync(path)) return;
  for (const line of fs.readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/\s+#.*$/, "");
  }
}
loadEnvFile(new URL("../.env", import.meta.url));

const LOCAL = process.argv.includes("--local") || process.env.KOLO_CHAIN === "local";

function local() {
  const d = JSON.parse(fs.readFileSync(new URL("../../shared/deployments/local.json", import.meta.url), "utf8"));
  return { circles: d.circles as Address, vault: d.vault as Address, fromBlock: BigInt(d.fromBlock), executor: d.executor as Address };
}

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is required`);
  return v;
}

/** Mainnet addresses: env vars win, otherwise shared/deployments/base.json written by Deploy.s.sol. */
function mainnet() {
  const p = new URL("../../shared/deployments/base.json", import.meta.url);
  if (!fs.existsSync(p)) return undefined;
  const d = JSON.parse(fs.readFileSync(p, "utf8"));
  return { circles: d.circles as Address, vault: d.vault as Address, fromBlock: BigInt(d.fromBlock) };
}

/** A non-negative whole number from the environment. Throws on junk, so a typo can't silently lift a limit (NaN). */
function count(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${name} must be a whole number, got "${v}"`);
  return n;
}

/** A non-negative integer amount (wei, USDC units) from the environment. Empty uses the default; junk throws
 * (BigInt("") is 0n, which would silently zero a reserve). */
export function wei(name: string, fallback: bigint): bigint {
  const v = process.env[name]?.trim();
  if (v === undefined || v === "") return fallback;
  if (!/^\d+$/.test(v)) throw new Error(`${name} must be a whole number of wei, got "${v}"`);
  return BigInt(v);
}

const l = LOCAL ? local() : undefined;
const m = LOCAL ? undefined : mainnet();
const lowGasWei = wei("LOW_GAS_WEI", 1_000_000_000_000_000n); // 0.001 ETH

export const config = {
  local: LOCAL,
  rpcUrl: process.env.BASE_RPC_URL ?? (LOCAL ? "http://127.0.0.1:8545" : "https://base-rpc.publicnode.com"),
  circles: (l?.circles ?? process.env.CIRCLES_ADDRESS ?? m?.circles ?? req("CIRCLES_ADDRESS")) as Address,
  vault: (l?.vault ?? process.env.VAULT_ADDRESS ?? m?.vault ?? req("VAULT_ADDRESS")) as Address,
  fromBlock: l?.fromBlock ?? BigInt(process.env.DEPLOY_BLOCK ?? m?.fromBlock ?? req("DEPLOY_BLOCK")),
  /** Local fork: anvil's unlocked executor account. Mainnet: EXECUTOR_PRIVATE_KEY. */
  executorUnlocked: l?.executor,
  executorKey: LOCAL ? undefined : (req("EXECUTOR_PRIVATE_KEY") as Hex),
  builderCode: process.env.BUILDER_CODE ?? BUILDER_CODE,
  tickSeconds: Number(process.env.TICK_SECONDS ?? 60),
  logChunk: BigInt(process.env.LOG_CHUNK ?? 9_000), // ~30 min of 200 ms blocks
  dataDir: process.env.DATA_DIR ?? new URL("../data/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"),
  port: Number(process.env.PORT ?? 8787),
  webOrigins: parseOrigins(process.env.WEB_ORIGIN),
  vapid: process.env.VAPID_PUBLIC_KEY
    ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: req("VAPID_PRIVATE_KEY"), subject: process.env.VAPID_SUBJECT ?? "mailto:hello@kolo.app" }
    : undefined,
  /** Operator alerts (low gas, failing or stuck agent). Slack- or Discord-style incoming webhook. */
  alertWebhook: process.env.ALERT_WEBHOOK_URL,
  /** Warn when the executor holds less than this (wei). A payout costs roughly 0.00001-0.0001 ETH on Base. */
  lowGasWei,
  /**
   * Gas starter (POST /gas/request): while the paymaster is off, the executor sends new users a few cents of ETH
   * so their smart wallet can pay its own network fees. Set GAS_STARTER_DAILY_CAP=0 to switch it off.
   */
  gasStarter: {
    amountWei: wei("GAS_STARTER_WEI", 50_000_000_000_000n), // 0.00005 ETH
    minUsdc: wei("GAS_STARTER_MIN_USDC", 1_000_000n), // $1
    thresholdWei: wei("GAS_STARTER_THRESHOLD_WEI", 10_000_000_000_000n), // 0.00001 ETH
    cooldownS: count("GAS_STARTER_COOLDOWN_S", 7 * 86400),
    dailyCap: count("GAS_STARTER_DAILY_CAP", 30),
    /** Never below the low-gas alert level: starters must not eat the money payouts and autosaves run on. */
    reserveWei: max(wei("GAS_STARTER_RESERVE_WEI", 2_000_000_000_000_000n), lowGasWei), // 0.002 ETH
    /** A plain transfer is ~21k gas (~27k into a smart wallet); more means an expensive fallback. */
    maxGas: 100_000n,
    /** Requests per IP (IPv6: per /64) per hour, any outcome. */
    perIpPerHour: count("GAS_STARTER_IP_LIMIT", 30),
  },
  /** Quote haircut applied to Aero quotes before they become minOuts. */
  quoteHaircutBps: 10n,
  /** Aero's fee hook reverts ("IG") when swaps run on the bare gas estimate. */
  gasBufferPct: 150n,
};

export type Config = typeof config;

function max(a: bigint, b: bigint): bigint {
  return a > b ? a : b;
}
