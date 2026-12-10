// Kolo agent: a deterministic keeper for savings circles and autosaves, plus notifications.
//   node src/main.ts --local          (anvil fork, see agent/scripts/dev-chain.ts)
//   node src/main.ts                  (mainnet; needs .env, see .env.example)
//   node src/main.ts --local --once   (single tick, for tests/cron)
import { config } from "./config.ts";
import { executorAddress, publicClient } from "./chain.ts";
import { loadState, saveState } from "./store.ts";
import { syncIndex } from "./indexer.ts";
import { runAutosaves, runCircles, runRecaps } from "./jobs.ts";
import { Outbox, flush } from "./notify.ts";
import { startServer } from "./server.ts";
import { AlertSender, evaluate, type Health } from "./alerts.ts";
import { createGasStarter } from "./starter.ts";
import { log } from "./log.ts";

const ONCE = process.argv.includes("--once");
const state = loadState();
const save = () => saveState(state);
const health: Health = { startedAt: Date.now(), consecutiveFailures: 0 };
const alerts = new AlertSender(config.alertWebhook, config.local ? "Kolo agent (local)" : "Kolo agent");
const alertOptions = { tickSeconds: config.tickSeconds, lowGasWei: config.lowGasWei, stuckSeconds: 3600 };

async function tick() {
  const outbox = new Outbox();
  const now = Number((await publicClient.getBlock()).timestamp); // chain time, not wall clock (forks warp)
  const n = await syncIndex(state, outbox, now);
  if (n) log("index", `${n} new events, at block ${state.lastBlock}`);
  await runCircles(state, outbox, now);
  await runAutosaves(state, outbox, now);
  // Index again so a payout made in this tick is in this week's recap.
  await syncIndex(state, outbox, now);
  await runRecaps(state, outbox, now);
  await flush(state, outbox, now);
  state.lastTick = now;
  save();
  health.executorWei = await publicClient.getBalance({ address: executorAddress });
  // Topped up enough for another starter: clear the "gas starters paused" alert.
  const gs = config.gasStarter;
  if (health.gasStarterLowReserve !== undefined && health.executorWei >= gs.reserveWei + 2n * gs.amountWei) delete health.gasStarterLowReserve;
  return now;
}

log(
  "agent",
  `${config.local ? "LOCAL FORK" : "MAINNET"} circles=${config.circles} vault=${config.vault} executor=${executorAddress} builder=${config.builderCode} push=${config.vapid ? "on" : "off"} gasStarter=${config.gasStarter.dailyCap > 0 ? `${config.gasStarter.amountWei}wei x${config.gasStarter.dailyCap}/day` : "off"}`,
);

if (ONCE) {
  await tick();
  process.exit(0);
}

const gasStarter = createGasStarter({
  getState: () => state,
  save,
  onLowReserve: (wei) => (health.gasStarterLowReserve = wei),
  onSent: () => delete health.gasStarterLowReserve,
});
startServer(() => state, save, () => health, gasStarter);
let running = false;
async function loop() {
  if (running) return; // never overlap ticks (one executor nonce stream)
  running = true;
  let chainNow = state.lastTick ?? 0;
  try {
    chainNow = await tick();
    health.lastTickAt = Date.now();
    health.consecutiveFailures = 0;
  } catch (e) {
    health.consecutiveFailures++;
    health.lastError = (e as Error).message.split("\n")[0].slice(0, 200);
    log("agent", `tick failed: ${health.lastError}`);
  } finally {
    running = false;
  }
  await alerts.send(evaluate(health, state.waiting, chainNow, Date.now(), alertOptions), Date.now());
}
await loop();
setInterval(loop, config.tickSeconds * 1000);
