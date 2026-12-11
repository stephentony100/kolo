import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DAY,
  RateLimiter,
  decideGasStarter,
  forgetGasStarter,
  ipKey,
  emptyGas,
  lastSentAt,
  normalizeGas,
  recordGasStarter,
  sentLast24h,
  type GasFacts,
  type GasRules,
} from "../src/gas.ts";
import { Mutex } from "../src/lock.ts";
import { evaluate, type Health } from "../src/alerts.ts";

const R: GasRules = {
  amountWei: 50_000_000_000_000n,
  minUsdc: 1_000_000n,
  thresholdWei: 10_000_000_000_000n,
  cooldownS: 7 * DAY,
  dailyCap: 30,
  reserveWei: 2_000_000_000_000_000n,
  maxGas: 100_000n,
};
const NOW = 1_800_000_000;
const ok: GasFacts = { usdc: 5_000_000n, eth: 0n, executorWei: 10n ** 17n, feeWei: 1_000_000_000n, sentLast24h: 0, now: NOW };

test("a signed-up user with USDC and no ETH gets a starter", () => {
  assert.deepEqual(decideGasStarter(ok, R), { status: "send" });
});

test("ETH threshold: at or above it is not needed, one wei below is", () => {
  assert.deepEqual(decideGasStarter({ ...ok, eth: R.thresholdWei }, R), { status: "not_needed" });
  assert.deepEqual(decideGasStarter({ ...ok, eth: R.thresholdWei - 1n }, R), { status: "send" });
  // Having ETH wins over every other rule (nothing to do, nothing to explain).
  assert.deepEqual(decideGasStarter({ ...ok, eth: R.thresholdWei, usdc: 0n, sentLast24h: 99 }, R), { status: "not_needed" });
});

test("USDC minimum: exactly $1 is enough, a cent less is not", () => {
  assert.deepEqual(decideGasStarter({ ...ok, usdc: 1_000_000n }, R), { status: "send" });
  assert.deepEqual(decideGasStarter({ ...ok, usdc: 999_999n }, R), { status: "not_eligible", reason: "low_usdc" });
  assert.deepEqual(decideGasStarter({ ...ok, usdc: 0n }, R), { status: "not_eligible", reason: "low_usdc" });
});

test("cooldown: refused until exactly cooldownS has passed", () => {
  assert.deepEqual(decideGasStarter({ ...ok, lastSentAt: NOW - R.cooldownS + 1 }, R), { status: "not_eligible", reason: "recently_sent" });
  assert.deepEqual(decideGasStarter({ ...ok, lastSentAt: NOW - R.cooldownS }, R), { status: "send" });
  assert.deepEqual(decideGasStarter({ ...ok, lastSentAt: NOW }, R), { status: "not_eligible", reason: "recently_sent" });
});

test("daily cap: the 30th send is allowed, the 31st is not; a cap of 0 switches it off", () => {
  assert.deepEqual(decideGasStarter({ ...ok, sentLast24h: 29 }, R), { status: "send" });
  assert.deepEqual(decideGasStarter({ ...ok, sentLast24h: 30 }, R), { status: "unavailable", reason: "daily_cap" });
  assert.deepEqual(decideGasStarter(ok, { ...R, dailyCap: 0 }), { status: "unavailable", reason: "daily_cap" });
});

test("reserve: the executor must keep reserveWei after the starter and its fee", () => {
  const exact = R.reserveWei + R.amountWei + ok.feeWei!;
  assert.deepEqual(decideGasStarter({ ...ok, executorWei: exact }, R), { status: "send" });
  assert.deepEqual(decideGasStarter({ ...ok, executorWei: exact - 1n }, R), { status: "unavailable", reason: "low_reserve" });
  assert.deepEqual(decideGasStarter({ ...ok, executorWei: 0n }, R), { status: "unavailable", reason: "low_reserve" });
  // The pre-check (outside the executor lock) has no executor balance and skips the reserve rule.
  assert.deepEqual(decideGasStarter({ ...ok, executorWei: undefined }, R), { status: "send" });
});

test("per-address reasons come before the global limits", () => {
  assert.deepEqual(decideGasStarter({ ...ok, usdc: 0n, sentLast24h: 30, executorWei: 0n }, R), { status: "not_eligible", reason: "low_usdc" });
  assert.deepEqual(decideGasStarter({ ...ok, lastSentAt: NOW, sentLast24h: 30 }, R), { status: "not_eligible", reason: "recently_sent" });
});

test("ledger: records cooldowns per address (case-insensitive), totals and the 24h window", () => {
  const g = emptyGas();
  recordGasStarter(g, "0xAbC0000000000000000000000000000000000001", "0x01", R.amountWei, NOW, R.cooldownS);
  recordGasStarter(g, "0xabc0000000000000000000000000000000000002", "0x02", R.amountWei, NOW + 10, R.cooldownS);
  assert.equal(lastSentAt(g, "0xABC0000000000000000000000000000000000001"), NOW);
  assert.equal(lastSentAt(g, "0xabc0000000000000000000000000000000000003"), undefined);
  assert.equal(g.total, 2);
  assert.equal(g.totalWei, (2n * R.amountWei).toString());
  assert.equal(sentLast24h(g, NOW + 10), 2);
  assert.equal(sentLast24h(g, NOW + DAY - 1), 2);
  assert.equal(sentLast24h(g, NOW + DAY), 1, "the first send has left the 24h window");
  assert.equal(sentLast24h(g, NOW + DAY + 10), 0);
  assert.deepEqual(g.log[0], { address: "0xabc0000000000000000000000000000000000001", tx: "0x01", wei: R.amountWei.toString(), at: NOW });
});

test("ledger: daily cap accounting across a day, old entries pruned but totals kept", () => {
  const g = emptyGas();
  for (let i = 0; i < 30; i++) recordGasStarter(g, `0x${i.toString(16).padStart(40, "0")}`, `0x${i}`, R.amountWei, NOW + i, R.cooldownS);
  assert.equal(sentLast24h(g, NOW + 30), 30);
  assert.equal(decideGasStarter({ ...ok, now: NOW + 30, sentLast24h: sentLast24h(g, NOW + 30) }, R).status, "unavailable");
  // A day later the window is clear again.
  const later = NOW + DAY + 30;
  assert.equal(decideGasStarter({ ...ok, now: later, sentLast24h: sentLast24h(g, later) }, R).status, "send");
  recordGasStarter(g, "0xffff000000000000000000000000000000000000", "0xff", R.amountWei, later, R.cooldownS);
  assert.equal(g.recent.length, 1, "send times older than 24h are dropped");
  assert.equal(Object.keys(g.last).length, 31, "cooldowns are kept for the whole cooldown");
  recordGasStarter(g, "0xeeee000000000000000000000000000000000000", "0xee", R.amountWei, NOW + R.cooldownS + 30, R.cooldownS);
  assert.deepEqual(Object.keys(g.last).sort(), ["0xeeee000000000000000000000000000000000000", "0xffff000000000000000000000000000000000000"]);
  assert.equal(g.total, 32);
});

test("normalizeGas: missing, partial or malformed ledgers load as empty parts", () => {
  assert.deepEqual(normalizeGas(undefined), emptyGas());
  assert.deepEqual(normalizeGas(null), emptyGas());
  assert.deepEqual(normalizeGas("x"), emptyGas());
  assert.deepEqual(normalizeGas({ total: 3, totalWei: "nope", recent: "x" }), { ...emptyGas(), total: 3 });
  const full = { last: { "0xa": 1 }, recent: [1], total: 1, totalWei: "5", log: [{ address: "0xa", tx: "0x1", wei: "5", at: 1 }] };
  assert.deepEqual(normalizeGas(full), full);
});

test("rate limiter: N per key per window", () => {
  const rl = new RateLimiter(3, 3600_000);
  const t = 1_000_000;
  assert.deepEqual([rl.hit("a", t), rl.hit("a", t), rl.hit("a", t), rl.hit("a", t)], [true, true, true, false]);
  assert.equal(rl.hit("b", t), true, "keys are independent");
  assert.equal(rl.hit("a", t + 3600_000 - 1), false);
  assert.equal(rl.hit("a", t + 3600_000), true, "window has passed");
});

test("mutex runs one at a time, in order, and survives a failure", async () => {
  const m = new Mutex();
  const order: string[] = [];
  let running = 0;
  const job = (name: string, ms: number, fail = false) =>
    m.run(async () => {
      running++;
      assert.equal(running, 1, "never two at once");
      order.push(`start ${name}`);
      await new Promise((r) => setTimeout(r, ms));
      order.push(`end ${name}`);
      running--;
      if (fail) throw new Error(name);
      return name;
    });
  const a = job("a", 20);
  const b = job("b", 1, true);
  const c = job("c", 1);
  assert.equal(m.pending, 3);
  assert.equal(await a, "a");
  await assert.rejects(b, /b/);
  assert.equal(await c, "c");
  assert.deepEqual(order, ["start a", "end a", "start b", "end b", "start c", "end c"]);
  assert.equal(m.pending, 0);
});

test("a refused starter (reserve) raises an operator alert", () => {
  const T = 1_800_000_000_000;
  const h: Health = { startedAt: T, lastTickAt: T, consecutiveFailures: 0, executorWei: 10n ** 16n };
  const O = { tickSeconds: 60, lowGasWei: 10n ** 15n, stuckSeconds: 3600 };
  assert.deepEqual(evaluate(h, {}, 0, T, O), []);
  const a = evaluate({ ...h, gasStarterLowReserve: 2_000_000_000_000_000n }, {}, 0, T, O);
  assert.equal(a[0].key, "gas-starter-reserve");
  assert.match(a[0].text, /0\.002 ETH/);
});

test("recipient gas: up to maxGas is fine, more (or a rejected transfer) is an unsupported wallet", () => {
  assert.deepEqual(decideGasStarter({ ...ok, gas: 100_000n }, R), { status: "send" });
  assert.deepEqual(decideGasStarter({ ...ok, gas: 100_001n }, R), { status: "not_eligible", reason: "unsupported_wallet" });
  assert.deepEqual(decideGasStarter({ ...ok, gas: null }, R), { status: "not_eligible", reason: "unsupported_wallet" });
  // Checked before the global limits, after the per-address ones.
  assert.deepEqual(decideGasStarter({ ...ok, gas: 500_000n, sentLast24h: 30 }, R).status, "not_eligible");
  assert.deepEqual(decideGasStarter({ ...ok, gas: 500_000n, usdc: 0n }, R), { status: "not_eligible", reason: "low_usdc" });
});

test("a reverted starter is forgotten: no cooldown, totals undone, still counted toward the daily cap", () => {
  const g = emptyGas();
  const A = "0xAbC0000000000000000000000000000000000001";
  recordGasStarter(g, "0xabc0000000000000000000000000000000000009", "0x09", R.amountWei, NOW - 5, R.cooldownS);
  recordGasStarter(g, A, "0x01", R.amountWei, NOW, R.cooldownS);
  forgetGasStarter(g, A, "0x01");
  assert.equal(lastSentAt(g, A), undefined);
  assert.equal(decideGasStarter({ ...ok, lastSentAt: lastSentAt(g, A), sentLast24h: sentLast24h(g, NOW) }, R).status, "send");
  assert.equal(g.total, 1);
  assert.equal(g.totalWei, R.amountWei.toString());
  assert.deepEqual(g.log.map((x) => x.tx), ["0x09"]);
  assert.equal(sentLast24h(g, NOW), 2);
  forgetGasStarter(g, A, "0xnope"); // unknown tx: no-op
  assert.equal(g.total, 1);
});

test("ipKey: IPv4 as is, IPv6 by /64, IPv4-mapped as IPv4", () => {
  assert.equal(ipKey("1.2.3.4"), "1.2.3.4");
  assert.equal(ipKey("::ffff:1.2.3.4"), "1.2.3.4");
  assert.equal(ipKey("2001:db8:85a3:0042:1000:8a2e:370:7334"), "2001:db8:85a3:42::/64");
  assert.equal(ipKey("2001:DB8:85a3:42::1"), "2001:db8:85a3:42::/64");
  assert.equal(ipKey("2001:db8:85a3:42:ffff::9"), "2001:db8:85a3:42::/64", "same /64, different host");
  assert.equal(ipKey("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(ipKey("[2001:db8:1:2::1]"), "2001:db8:1:2::/64");
  assert.equal(ipKey("fe80::1%eth0"), "fe80:0:0:0::/64");
  assert.equal(ipKey("::1"), "0:0:0:0::/64");
});
