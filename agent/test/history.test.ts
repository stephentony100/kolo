import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { encodeAbiParameters, encodeEventTopics, getAddress, type Log } from "viem";
import { koloCirclesAbi } from "../../shared/src/abis.ts";

// config.ts reads the environment at import time, so set it up before importing anything that uses it.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kolo-agent-test-"));
Object.assign(process.env, {
  CIRCLES_ADDRESS: "0x00000000000000000000000000000000000c1c1e",
  VAULT_ADDRESS: "0x000000000000000000000000000000000000ba11",
  DEPLOY_BLOCK: "100",
  EXECUTOR_PRIVATE_KEY: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", // anvil account 0
  DATA_DIR: dataDir,
  PORT: "0",
  WEB_ORIGIN: "https://kolo.test",
});
const { config } = await import("../src/config.ts");
const { apply } = await import("../src/indexer.ts");
const { Outbox } = await import("../src/notify.ts");
const { loadState, saveState } = await import("../src/store.ts");
const { startServer } = await import("../src/server.ts");

after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

const ALICE = getAddress("0xabcdef0000000000000000000000000000000001");
const BOB = getAddress("0xabcdef0000000000000000000000000000000002");
const TX = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as const;

/** A real encoded circles log, so the test also checks the indexer's arg names against the ABI. */
function circlesLog(eventName: "RoundPaid" | "ContributionMissed", args: Record<string, unknown>, n: number): Log {
  const ev = koloCirclesAbi.find((x) => x.type === "event" && x.name === eventName) as {
    inputs: readonly { name: string; type: string; indexed?: boolean }[];
  };
  const nonIndexed = ev.inputs.filter((i) => !i.indexed);
  return {
    address: config.circles,
    topics: encodeEventTopics({ abi: koloCirclesAbi, eventName, args } as never),
    data: encodeAbiParameters(nonIndexed, nonIndexed.map((i) => args[i.name])),
    blockNumber: BigInt(1000 + n),
    blockHash: TX(9000 + n),
    transactionHash: TX(n),
    transactionIndex: 0,
    logIndex: 0,
    removed: false,
  } as unknown as Log;
}

function paid(id: bigint, round: bigint, recipient: string, usdcIn: bigint, n: number, held = false) {
  return circlesLog("RoundPaid", { id, round, recipient, usdcIn, outs: [usdcIn * 10n ** 9n, 7n], held }, n);
}

function indexed() {
  const s = loadState();
  const o = new Outbox();
  // Circle 1 pays round 1 before round 0 lands in the list (e.g. a held round 0 released later): the API sorts by round.
  apply(s, o, paid(1n, 1n, BOB, 15_000_000n, 1, true), 1_700_000_100, false);
  apply(s, o, paid(1n, 0n, ALICE, 15_000_000n, 2), 1_700_000_200, false);
  apply(s, o, paid(2n, 0n, BOB, 30_000_000n, 3), 1_700_000_300, false);
  apply(s, o, circlesLog("ContributionMissed", { id: 1n, round: 1n, member: BOB, coveredByDeposit: true }, 4), 1_700_000_400, false);
  apply(s, o, circlesLog("ContributionMissed", { id: 2n, round: 0n, member: ALICE, coveredByDeposit: false }, 5), 1_700_000_500, false);
  return s;
}

test("indexing records payouts and missed contributions with amounts as strings", () => {
  const s = indexed();
  assert.equal(s.payouts.length, 3);
  assert.deepEqual(s.payouts[0], {
    circle: "1",
    round: 1,
    recipient: BOB.toLowerCase(),
    usdcIn: "15000000",
    outs: ["15000000000000000", "7"],
    held: true,
    tx: TX(1),
    ts: 1_700_000_100,
  });
  assert.equal(s.stats.roundsPaidOut, 3);
  assert.deepEqual(s.missed, [
    { circle: "1", round: 1, member: BOB.toLowerCase(), coveredByDeposit: true },
    { circle: "2", round: 0, member: ALICE.toLowerCase(), coveredByDeposit: false },
  ]);
});

test("an older state file loads safely and is re-indexed, keeping subscriptions and the sent log", () => {
  const s = indexed();
  const { payouts: _p, missed: _m, ...old } = { ...s, version: 1, lastBlock: "5000" };
  const sub = { endpoint: "https://push.example/1", keys: { p256dh: "k", auth: "a" } };
  fs.writeFileSync(
    path.join(dataDir, "state.json"),
    JSON.stringify({ ...old, subscriptions: { [ALICE.toLowerCase()]: [sub] }, sent: { "paid:1:0:x": 1 } }),
  );
  const loaded = loadState();
  assert.equal(loaded.version, 2);
  assert.deepEqual(loaded.payouts, []);
  assert.deepEqual(loaded.missed, []);
  assert.equal(loaded.lastBlock, "99", "rebuilds from the deploy block");
  assert.equal(loaded.stats.roundsPaidOut, 0, "stats are rebuilt with the index, not double counted");
  assert.deepEqual(loaded.subscriptions[ALICE.toLowerCase()], [sub]);
  assert.deepEqual(loaded.sent, { "paid:1:0:x": 1 });

  // A current file comes back as saved.
  saveState(s);
  assert.deepEqual(loadState(), JSON.parse(JSON.stringify(s)));
  fs.rmSync(path.join(dataDir, "state.json"));
});

test("payouts and missed endpoints", async (t) => {
  const s = indexed();
  // 60 more payouts on circle 3, to check the recent limit is capped.
  for (let i = 0; i < 60; i++) apply(s, new Outbox(), paid(3n, BigInt(i), ALICE, 1_000_000n, 100 + i), 1_700_001_000 + i, false);
  const server = startServer(
    () => s,
    () => {},
    () => ({ startedAt: Date.now(), consecutiveFailures: 0 }),
  );
  t.after(() => server.close());
  if (!server.listening) await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = async (p: string) => {
    const r = await fetch(base + p);
    return { status: r.status, cors: r.headers.get("access-control-allow-origin"), body: (await r.json()) as any };
  };

  const one = await get("/payouts?circle=1");
  assert.equal(one.status, 200);
  assert.equal(one.cors, "https://kolo.test");
  assert.deepEqual(one.body, {
    payouts: [
      { round: 0, recipient: ALICE.toLowerCase(), usdcIn: "15000000", outs: ["15000000000000000", "7"], held: false, tx: TX(2), ts: 1_700_000_200 },
      { round: 1, recipient: BOB.toLowerCase(), usdcIn: "15000000", outs: ["15000000000000000", "7"], held: true, tx: TX(1), ts: 1_700_000_100 },
    ],
  });
  assert.deepEqual((await get("/payouts?circle=9")).body, { payouts: [] });

  const recent = await get("/payouts/recent?limit=2");
  assert.deepEqual(
    recent.body.payouts.map((p: { id: string; round: number; ts: number }) => [p.id, p.round, p.ts]),
    [
      ["3", 59, 1_700_001_059],
      ["3", 58, 1_700_001_058],
    ],
  );
  assert.deepEqual(Object.keys(recent.body.payouts[0]).sort(), ["held", "id", "outs", "recipient", "round", "ts", "tx", "usdcIn"]);
  assert.equal((await get("/payouts/recent?limit=1000")).body.payouts.length, 50);
  assert.equal((await get("/payouts/recent")).body.payouts.length, 8);

  assert.deepEqual((await get("/missed?circle=1")).body, { missed: [{ round: 1, member: BOB.toLowerCase(), coveredByDeposit: true }] });
  assert.deepEqual((await get("/missed?circle=3")).body, { missed: [] });

  for (const p of ["/payouts", "/payouts?circle=abc", "/missed?circle=-1"]) assert.equal((await get(p)).status, 400, p);
});
