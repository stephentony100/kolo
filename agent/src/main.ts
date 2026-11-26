// Kolo agent: a deterministic keeper for savings circles and autosaves, plus notifications.
//   node src/main.ts --local          (anvil fork, see agent/scripts/dev-chain.ts)
//   node src/main.ts                  (mainnet; needs .env, see .env.example)
//   node src/main.ts --local --once   (single tick, for tests/cron)
import { config } from "./config.ts";
import { executorAddress, publicClient } from "./chain.ts";
import { loadState, saveState } from "./store.ts";
import { syncIndex } from "./indexer.ts";
import { runAutosaves, runCircles } from "./jobs.ts";
import { Outbox, flush } from "./notify.ts";
import { startServer } from "./server.ts";
import { log } from "./log.ts";

const ONCE = process.argv.includes("--once");
const state = loadState();
const save = () => saveState(state);

async function tick() {
  const outbox = new Outbox();
  const now = Number((await publicClient.getBlock()).timestamp); // chain time, not wall clock (forks warp)
  const n = await syncIndex(state, outbox, now);
  if (n) log("index", `${n} new events, at block ${state.lastBlock}`);
  await runCircles(state, outbox, now);
  await runAutosaves(state, outbox, now);
  await flush(state, outbox, now);
  state.lastTick = now;
  save();
}

log(
  "agent",
  `${config.local ? "LOCAL FORK" : "MAINNET"} circles=${config.circles} vault=${config.vault} executor=${executorAddress} builder=${config.builderCode} push=${config.vapid ? "on" : "off"}`,
);

if (ONCE) {
  await tick();
  process.exit(0);
}

startServer(() => state, save);
let running = false;
async function loop() {
  if (running) return; // never overlap ticks (one executor nonce stream)
  running = true;
  try {
    await tick();
  } catch (e) {
    log("agent", `tick failed: ${(e as Error).message.split("\n")[0]}`);
  } finally {
    running = false;
  }
}
await loop();
setInterval(loop, config.tickSeconds * 1000);
