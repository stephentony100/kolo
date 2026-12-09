import { test } from "node:test";
import assert from "node:assert/strict";
import type { PublicClient } from "viem";
import { getLogsChunked, LOG_RANGE, logWindows, parseLogRange } from "../src/lib/logs.ts";

const w = (fromBlock: bigint, toBlock: bigint) => ({ fromBlock, toBlock });

test("windows cover the span exactly, inclusive, in order", () => {
  assert.deepEqual(logWindows(100n, 349n, 100n), [w(100n, 199n), w(200n, 299n), w(300n, 349n)]);
  assert.deepEqual(logWindows(100n, 299n, 100n), [w(100n, 199n), w(200n, 299n)], "no empty tail window");
  assert.deepEqual(logWindows(7n, 7n, 50_000n), [w(7n, 7n)]);
  assert.deepEqual(logWindows(10n, 9n, 100n), [], "deploy block ahead of latest: nothing to read");
});

test("a real ~200k-block span at the default range stays within the RPC's limit", () => {
  const ws = logWindows(30_000_000n, 30_200_000n, LOG_RANGE);
  assert.equal(LOG_RANGE, 50_000n);
  assert.equal(ws.length, 5);
  for (const x of ws) assert.ok(x.toBlock - x.fromBlock + 1n <= 50_000n);
  for (let i = 1; i < ws.length; i++) assert.equal(ws[i].fromBlock, ws[i - 1].toBlock + 1n, "no gaps or overlaps");
});

test("bad range is rejected", () => {
  assert.throws(() => logWindows(0n, 10n, 0n));
});

test("getLogsChunked keeps block order when windows finish out of order, with at most 4 in flight", async () => {
  let inFlight = 0;
  let peak = 0;
  const calls: bigint[] = [];
  const client = {
    getBlockNumber: async () => 1_049n,
    getLogs: async ({ fromBlock, toBlock }: { fromBlock: bigint; toBlock: bigint }) => {
      calls.push(fromBlock);
      peak = Math.max(peak, ++inFlight);
      // Earlier windows answer slower, so completion order is reversed.
      await new Promise((r) => setTimeout(r, Number(2_000n - fromBlock) / 100));
      inFlight--;
      return [{ blockNumber: fromBlock }, { blockNumber: toBlock }];
    },
  } as unknown as PublicClient;
  const logs = await getLogsChunked(client, {} as never, { fromBlock: 0n, range: 100n });
  assert.equal(calls.length, 11);
  assert.ok(peak <= 4 && peak > 1, `peak concurrency ${peak}`);
  const blocks = logs.map((l) => (l as { blockNumber: bigint }).blockNumber);
  assert.deepEqual(blocks, [...blocks].sort((a, b) => Number(a - b)));
  assert.equal(blocks[0], 0n);
  assert.equal(blocks.at(-1), 1_049n);
});

test("NEXT_PUBLIC_LOG_RANGE: positive integers are used, anything else falls back to 50,000", () => {
  assert.equal(parseLogRange("10000"), 10_000n);
  assert.equal(parseLogRange(" 2000 "), 2_000n);
  for (const bad of [undefined, "", " ", "0", "-5", "1.5", "50k", "abc", "1e5", "0x10", "99999999999999999999"])
    assert.equal(parseLogRange(bad), 50_000n, String(bad));
});
