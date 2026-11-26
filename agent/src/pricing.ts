import { parseAbi, zeroAddress, type Address } from "viem";
import { koloCirclesAbi } from "../../shared/src/abis.ts";
import { BASE_MAINNET } from "../../shared/src/addresses.ts";
import { STOCKS } from "../../shared/src/stocks.ts";
import { config } from "./config.ts";
import { publicClient } from "./chain.ts";
import { splitPot, waitingReason } from "./decide.ts";

const quoterAbi = parseAbi([
  "function quoteExactInputSingleV3(address pool, address tokenIn, uint256 amountIn, uint160 sqrtPriceLimitX96) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed)",
]);

export type MinOuts = { ok: true; minOuts: bigint[] } | { ok: false; reason: string };

/**
 * NAV-aware execution: for each basket entry, quote Aero, shave 10 bps, and require the result to clear the
 * contract's own NAV floor. If the floor reverts (stale/paused price) or the DEX is too far from NAV, wait.
 * `contract` is whichever Kolo contract will do the swap (both expose minOutFloor).
 */
export async function basketMinOuts(contract: Address, stockIdx: readonly number[], weightsBps: readonly number[], pot: bigint): Promise<MinOuts> {
  const parts = splitPot(pot, [...weightsBps]);
  const minOuts: bigint[] = [];
  for (let i = 0; i < stockIdx.length; i++) {
    const part = parts[i];
    if (part === 0n) {
      minOuts.push(0n);
      continue;
    }
    const stock = STOCKS[stockIdx[i]];
    let floor: bigint;
    try {
      floor = (await publicClient.readContract({
        address: contract,
        abi: koloCirclesAbi,
        functionName: "minOutFloor",
        args: [BigInt(stockIdx[i]), part],
      })) as bigint;
    } catch (e) {
      return { ok: false, reason: `${stock.ticker}: ${waitingReason(String((e as Error).message))}` };
    }
    const { result } = await publicClient.simulateContract({
      address: BASE_MAINNET.AERO_METAQUOTER,
      abi: quoterAbi,
      functionName: "quoteExactInputSingleV3",
      args: [stock.pool, BASE_MAINNET.USDC, part, 0n],
      account: zeroAddress,
    });
    const minOut = (result[0] * (10_000n - config.quoteHaircutBps)) / 10_000n;
    if (minOut < floor) {
      return {
        ok: false,
        reason: `${stock.ticker}: exchange price is more than 1% away from Coinbase's reference price. Waiting for it to come back in line.`,
      };
    }
    minOuts.push(minOut);
  }
  return { ok: true, minOuts };
}
