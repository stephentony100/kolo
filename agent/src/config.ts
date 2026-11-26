import fs from "node:fs";
import type { Address, Hex } from "viem";
import { BUILDER_CODE } from "../../shared/src/addresses.ts";

/** Minimal .env loader (no dependency). Real env vars win over the file. */
function loadEnvFile(path: URL) {
  if (!fs.existsSync(path)) return;
  for (const line of fs.readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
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

const l = LOCAL ? local() : undefined;
const m = LOCAL ? undefined : mainnet();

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
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  vapid: process.env.VAPID_PUBLIC_KEY
    ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: req("VAPID_PRIVATE_KEY"), subject: process.env.VAPID_SUBJECT ?? "mailto:hello@kolo.app" }
    : undefined,
  /** Operator alerts (low gas, failing or stuck agent). Slack- or Discord-style incoming webhook. */
  alertWebhook: process.env.ALERT_WEBHOOK_URL,
  /** Warn when the executor holds less than this (wei). A payout costs roughly 0.00001-0.0001 ETH on Base. */
  lowGasWei: BigInt(process.env.LOW_GAS_WEI ?? "1000000000000000"), // 0.001 ETH
  /** Quote haircut applied to Aero quotes before they become minOuts. */
  quoteHaircutBps: 10n,
  /** Aero's fee hook reverts ("IG") when swaps run on the bare gas estimate. */
  gasBufferPct: 150n,
};

export type Config = typeof config;
