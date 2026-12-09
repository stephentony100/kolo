#!/usr/bin/env node
// One command for the whole product on a local fork of Base mainnet (real tokenized stocks, real Aero pools):
//   pnpm demo              fork -> deploy -> fund dev accounts -> build + start web -> start agent
//   pnpm demo --no-build   reuse the last web build (faster; only if contract addresses didn't change)
//   pnpm demo --dev        run the web app with hot reload (next dev); WEB_PORT=3100 picks another port
// Then open http://localhost:3000 and follow TESTING.md. Ctrl+C stops everything.
// Needs Foundry (anvil, forge) and pnpm. Uses BASE_RPC_URL for the fork if set.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FORK_URL = process.env.BASE_RPC_URL ?? "https://base-rpc.publicnode.com";
const RPC = "http://127.0.0.1:8545";
const OWNER = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const LOGS = path.join(ROOT, ".demo-logs");
const WIN = process.platform === "win32";
const DEV = process.argv.includes("--dev"); // run `next dev` (hot reload) instead of build + start
const NO_BUILD = DEV || process.argv.includes("--no-build");
const WEB_PORT = process.env.WEB_PORT ?? "3000";

// Foundry installs to ~/.foundry/bin, which isn't always on PATH.
const foundryBin = path.join(os.homedir(), ".foundry", "bin");
const env = {
  ...process.env,
  PATH: `${foundryBin}${path.delimiter}${process.env.PATH}`,
  NEXT_TELEMETRY_DISABLED: "1",
  TICK_SECONDS: process.env.TICK_SECONDS ?? "15", // agent checks often so time warps pay out quickly
  WEB_ORIGIN: process.env.WEB_ORIGIN ?? `http://localhost:${WEB_PORT}`, // the agent's CORS allows the web app's port
};

const children = [];
fs.mkdirSync(LOGS, { recursive: true });

function step(msg) {
  console.log(`\n\x1b[1m▸ ${msg}\x1b[0m`);
}

function run(cmd, args, cwd, { quiet = false } = {}) {
  const r = spawnSync(cmd, args, { cwd, env, shell: WIN, encoding: "utf8" });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error(`${cmd} ${args.join(" ")} failed (exit ${r.status})`);
  }
  if (!quiet) process.stdout.write(r.stdout);
  return r.stdout;
}

function background(name, cmd, args, cwd) {
  const log = fs.openSync(path.join(LOGS, `${name}.log`), "w");
  const child = spawn(cmd, args, { cwd, env, shell: WIN, stdio: ["ignore", log, log] });
  children.push({ name, child });
  child.on("exit", (code) => {
    if (!stopping) console.error(`\n${name} exited (code ${code}). See .demo-logs/${name}.log`);
  });
  return child;
}

async function rpcUp() {
  try {
    const r = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
    });
    return (await r.json()).result === "0x2105";
  } catch {
    return false;
  }
}

async function httpUp(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function waitFor(what, check, seconds) {
  for (let i = 0; i < seconds; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${what} didn't come up in ${seconds}s. See .demo-logs/`);
}

let stopping = false;
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  console.log("\nStopping…");
  for (const { child } of children) {
    if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  process.exit(code);
}
process.on("SIGINT", () => stopAll());
process.on("SIGTERM", () => stopAll());

try {
  for (const port of [WEB_PORT, 8787]) {
    if (await httpUp(`http://localhost:${port}/`)) throw new Error(`Port ${port} is already in use. Stop whatever is running there first.`);
  }

  step("Starting a local fork of Base mainnet");
  if (await rpcUp()) console.log("  (reusing the fork already running on :8545)");
  else {
    background("anvil", "anvil", ["--fork-url", FORK_URL, "--hardfork", "base:Denim", "--port", "8545", "--silent"], ROOT);
    await waitFor("anvil", rpcUp, 60);
  }

  step("Deploying Kolo contracts to the fork");
  run(
    "forge",
    ["script", "script/DeployLocal.s.sol", "--rpc-url", RPC, "--broadcast", "--unlocked", "--sender", OWNER],
    path.join(ROOT, "contracts"),
    { quiet: true },
  );
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, "shared/deployments/local.json"), "utf8"));
  console.log(`  KoloCircles ${d.circles}\n  KoloVault   ${d.vault}`);

  step("Writing web/.env.local and funding 4 dev accounts with 500 USDC each");
  run("node", ["scripts/dev-chain.ts", "env"], path.join(ROOT, "agent"), { quiet: true });
  run("node", ["scripts/dev-chain.ts", "fund"], path.join(ROOT, "agent"), { quiet: true });
  fs.rmSync(path.join(ROOT, "agent/data/state.json"), { force: true });

  if (!NO_BUILD) {
    step("Building the web app (about a minute)");
    run("pnpm", ["exec", "next", "build"], path.join(ROOT, "web"), { quiet: true });
  }

  step("Starting the agent and the web app");
  background("agent", "node", ["src/main.ts", "--local"], path.join(ROOT, "agent"));
  background("web", "pnpm", ["exec", "next", DEV ? "dev" : "start", "-p", WEB_PORT], path.join(ROOT, "web"));
  await waitFor("agent", () => httpUp("http://localhost:8787/health"), 60);
  await waitFor("web app", () => httpUp(`http://localhost:${WEB_PORT}/`), 120);

  console.log(`
\x1b[1;32m✓ Kolo is running on a local fork of Base\x1b[0m

  App      http://localhost:${WEB_PORT}      (best at phone width: DevTools → device toolbar)
  Agent    http://localhost:8787/health
  Logs     .demo-logs/

  The dark bar at the top switches between 4 funded dev accounts and moves time forward.
  Follow TESTING.md for the full walkthrough. Ctrl+C stops everything.
`);
} catch (e) {
  console.error(`\n\x1b[31m✗ ${e.message}\x1b[0m`);
  stopAll(1);
}
