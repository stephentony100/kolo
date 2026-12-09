import type { AbiEvent, GetLogsParameters, GetLogsReturnType, PublicClient } from "viem";
import { DEPLOY_BLOCK } from "./chain";

/**
 * Widest eth_getLogs block span the RPC accepts. Base makes ~432k blocks a day and public RPCs cap the range
 * (publicnode: 50,000; mainnet.base.org refuses eth_getLogs entirely), so log reads walk the chain in windows.
 */
export const LOG_RANGE = parseLogRange(process.env.NEXT_PUBLIC_LOG_RANGE);

/** NEXT_PUBLIC_LOG_RANGE as a block count. Anything but a positive integer falls back to 50,000, never a throw at import. */
export function parseLogRange(raw: string | undefined): bigint {
  const v = raw?.trim();
  return v && /^\d{1,15}$/.test(v) && BigInt(v) > 0n ? BigInt(v) : 50_000n;
}

const CONCURRENCY = 4;

/** Inclusive [fromBlock, toBlock] windows of at most `range` blocks covering from..to, in block order. */
export function logWindows(from: bigint, to: bigint, range: bigint): { fromBlock: bigint; toBlock: bigint }[] {
  if (range < 1n) throw new Error("range must be at least 1 block");
  const out: { fromBlock: bigint; toBlock: bigint }[] = [];
  for (let start = from; start <= to; start += range) {
    const end = start + range - 1n;
    out.push({ fromBlock: start, toBlock: end > to ? to : end });
  }
  return out;
}

/**
 * client.getLogs from the deploy block to the latest block, split into LOG_RANGE windows with a few in flight
 * at once. Results come back in block order, like a single getLogs. Only a fallback: the agent's index is the
 * fast path.
 */
export async function getLogsChunked<const event extends AbiEvent>(
  client: PublicClient,
  params: Omit<GetLogsParameters<event>, "fromBlock" | "toBlock" | "blockHash">,
  { fromBlock = DEPLOY_BLOCK, range = LOG_RANGE }: { fromBlock?: bigint; range?: bigint } = {},
): Promise<GetLogsReturnType<event, [event], undefined, bigint, bigint>> {
  const latest = await client.getBlockNumber({ cacheTime: 0 });
  const windows = logWindows(fromBlock, latest, range);
  const results: GetLogsReturnType<event, [event], undefined, bigint, bigint>[] = new Array(windows.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, windows.length) }, async () => {
      while (next < windows.length) {
        const i = next++;
        results[i] = (await client.getLogs({ ...params, ...windows[i] } as GetLogsParameters<event>)) as GetLogsReturnType<
          event,
          [event],
          undefined,
          bigint,
          bigint
        >;
      }
    }),
  );
  return results.flat();
}
