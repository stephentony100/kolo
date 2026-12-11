import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";

// config.ts reads the environment at import time, so set it up before importing anything that uses it.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kolo-gas-test-"));
Object.assign(process.env, {
  CIRCLES_ADDRESS: "0x00000000000000000000000000000000000c1c1e",
  VAULT_ADDRESS: "0x000000000000000000000000000000000000ba11",
  DEPLOY_BLOCK: "100",
  EXECUTOR_PRIVATE_KEY: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", // anvil account 0
  DATA_DIR: dataDir,
  PORT: "0",
  WEB_ORIGIN: "https://kolo.test",
  GAS_STARTER_IP_LIMIT: "6",
  GAS_STARTER_WEI: "", // empty: the default, not 0
  GAS_STARTER_RESERVE_WEI: "5", // below LOW_GAS_WEI: clamped up to it
});
const { config, wei } = await import("../src/config.ts");
const { loadState, saveState } = await import("../src/store.ts");
const { startServer } = await import("../src/server.ts");
const { emptyGas, recordGasStarter } = await import("../src/gas.ts");
type GasResult = import("../src/starter.ts").GasResult;

after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
const FILE = path.join(dataDir, "state.json");
const ALICE = "0xabcdef0000000000000000000000000000000001";

test("wei settings: empty uses the default, junk throws, the reserve never drops below the low-gas level", () => {
  assert.equal(config.gasStarter.amountWei, 50_000_000_000_000n);
  assert.equal(config.gasStarter.reserveWei, config.lowGasWei);
  assert.equal(config.gasStarter.maxGas, 100_000n);
  process.env.KOLO_TEST_WEI = " 42 ";
  assert.equal(wei("KOLO_TEST_WEI", 1n), 42n);
  for (const junk of ["0x10", "1e18", "-5", "12 # note", "abc", "1.5"]) {
    process.env.KOLO_TEST_WEI = junk;
    assert.throws(() => wei("KOLO_TEST_WEI", 1n), /whole number/, junk);
  }
  delete process.env.KOLO_TEST_WEI;
  assert.equal(wei("KOLO_TEST_WEI", 7n), 7n);
});

test("a current (v2) state file written before the gas starter loads with an empty ledger, and round-trips", () => {
  const s = loadState();
  const { gas: _g, ...old } = s;
  fs.writeFileSync(FILE, JSON.stringify({ ...old, lastBlock: "5000", sent: { k: 1 } }));
  const loaded = loadState();
  assert.equal(loaded.lastBlock, "5000", "not re-indexed: only the ledger was missing");
  assert.deepEqual(loaded.sent, { k: 1 });
  assert.deepEqual(loaded.gas, emptyGas());

  recordGasStarter(loaded.gas, ALICE, "0x01", 5n, 1_800_000_000, 604_800);
  saveState(loaded);
  assert.deepEqual(loadState(), JSON.parse(JSON.stringify(loaded)));
  fs.rmSync(FILE);
});

test("the ledger survives an older-version re-index and a contracts change", () => {
  const s = loadState();
  recordGasStarter(s.gas, ALICE, "0x01", 5n, 1_800_000_000, 604_800);
  fs.writeFileSync(FILE, JSON.stringify({ ...s, version: 1 }));
  assert.equal(loadState().gas.total, 1, "older version");
  fs.writeFileSync(FILE, JSON.stringify({ ...s, contracts: "0xold:0xold" }));
  const moved = loadState();
  assert.equal(moved.gas.total, 1, "new deployment");
  assert.equal(moved.gas.last[ALICE], 1_800_000_000);
  fs.rmSync(FILE);
});

test("POST /gas/request: validates input, never 500s, rate limits per IP, reports stats", async (t) => {
  const s = loadState();
  const calls: string[] = [];
  const stub = async (address: string): Promise<GasResult> => {
    calls.push(address);
    if (address.endsWith("1")) return { status: "sent", tx: "0xfeed" };
    return { status: "not_eligible", reason: "low_usdc" };
  };
  const server = startServer(
    () => s,
    () => {},
    () => ({ startedAt: Date.now(), consecutiveFailures: 0 }),
    stub,
  );
  t.after(() => server.close());
  if (!server.listening) await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = async (body: string, ip = "1.1.1.1") => {
    const r = await fetch(base + "/gas/request", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `9.9.9.9, ${ip}` },
      body,
    });
    return { status: r.status, cors: r.headers.get("access-control-allow-origin"), body: (await r.json()) as Record<string, unknown> };
  };

  const sent = await post(JSON.stringify({ address: ALICE.toUpperCase().replace("0X", "0x") }));
  assert.equal(sent.status, 200);
  assert.equal(sent.cors, "https://kolo.test");
  assert.deepEqual(sent.body, { status: "sent", tx: "0xfeed" });
  assert.deepEqual(calls, [ALICE], "address is passed on lowercased");
  assert.deepEqual((await post(JSON.stringify({ address: "0xabcdef0000000000000000000000000000000002" }))).body, {
    status: "not_eligible",
    reason: "low_usdc",
  });

  const bads = ["{", "", "null", "[]", "5", '{"address":5}', '{"address":"0x123"}', '{"address":"hello"}', '{"addr":"' + ALICE + '"}'];
  for (const [i, bad] of bads.entries()) {
    const r = await post(bad, `2.2.2.${i}`);
    assert.equal(r.status, 400, bad);
    assert.equal(r.body.status, "bad_request", bad);
  }
  assert.equal(calls.length, 2, "bad input never reaches the starter");

  // GAS_STARTER_IP_LIMIT=6: the last X-Forwarded-For entry is the client; the spoofable first one is ignored.
  const ip3 = [];
  for (let i = 0; i < 7; i++) ip3.push((await post(JSON.stringify({ address: ALICE }), "3.3.3.3")).status);
  assert.deepEqual(ip3, [200, 200, 200, 200, 200, 200, 429]);
  assert.equal((await post(JSON.stringify({ address: ALICE }), "4.4.4.4")).status, 200, "another IP is unaffected");

  // IPv6 is limited per /64: rotating the host part doesn't get around it.
  const v6 = [];
  for (let i = 0; i < 7; i++) v6.push((await post(JSON.stringify({ address: ALICE }), `2001:db8:1:2::${i + 1}`)).status);
  assert.deepEqual(v6, [200, 200, 200, 200, 200, 200, 429]);
  assert.equal((await post(JSON.stringify({ address: ALICE }), "2001:db8:1:3::1")).status, 200, "another /64");

  const pre = await fetch(base + "/gas/request", { method: "OPTIONS" });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), "https://kolo.test");
  assert.equal((await fetch(base + "/gas/request")).status, 404, "GET is not a thing");

  recordGasStarter(s.gas, ALICE, "0x01", 50_000_000_000_000n, Math.floor(Date.now() / 1000), 604_800);
  const stats = (await (await fetch(base + "/stats")).json()) as Record<string, unknown>;
  assert.deepEqual(stats.gasStarters, { sent: 1, eth: "0.00005", last24h: 1 });
  assert.equal(stats.wallets, 0, "starters are not counted as users");
});

test("without a starter wired in, the endpoint does not exist", async (t) => {
  const s = loadState();
  const server = startServer(
    () => s,
    () => {},
    () => ({ startedAt: Date.now(), consecutiveFailures: 0 }),
  );
  t.after(() => server.close());
  if (!server.listening) await new Promise((r) => server.once("listening", r));
  const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/gas/request`, {
    method: "POST",
    body: JSON.stringify({ address: ALICE }),
  });
  assert.equal(r.status, 404);
});
