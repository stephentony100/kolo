import { parseAbi, zeroAddress, type Address, type PublicClient } from "viem";
import { koloCirclesAbi } from "./abis.ts";
import { BASE_MAINNET } from "./addresses.ts";
import { STOCKS } from "./stocks.ts";

// NAV-aware quoting, shared by the agent (executor swaps) and the web app (user goal deposits) so both
// build minOuts the same way: Aero quote minus a small haircut, which must clear the contract's own
// Chainlink-based floor. Anything else means "wait", with a reason a person can read.

const quoterAbi = parseAbi([
  "function quoteExactInputSingleV3(address pool, address tokenIn, uint256 amountIn, uint160 sqrtPriceLimitX96) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed)",
]);

export const QUOTE_HAIRCUT_BPS = 10n;

export type WaitCode = "market-closed" | "oracle-paused" | "bad-price" | "dex-off-nav" | "error";
export type MinOuts = { ok: true; minOuts: bigint[] } | { ok: false; code: WaitCode; reason: string };

/** Split a pot across basket weights exactly like KoloBase._buyBasket (remainder to the last entry). */
export function splitPot(pot: bigint, weightsBps: readonly number[]): bigint[] {
  let spent = 0n;
  return weightsBps.map((w, i) => {
    const part = i === weightsBps.length - 1 ? pot - spent : (pot * BigInt(w)) / 10_000n;
    spent += part;
    return part;
  });
}

/** Turn a contract revert into a code + the reason we show people while a buy waits. */
export function classifyRevert(err: string): { code: WaitCode; reason: string } {
  if (/StalePrice/.test(err)) return { code: "market-closed", reason: "US market closed. Waiting for a fresh price before buying." };
  if (/OraclePaused/.test(err))
    return { code: "oracle-paused", reason: "Coinbase paused this stock's price for a corporate action. Waiting until it clears." };
  if (/BadPrice/.test(err)) return { code: "bad-price", reason: "The price feed returned an invalid price. Waiting." };
  return { code: "error", reason: err.split("\n")[0].slice(0, 160) };
}

/**
 * minOuts for buying `pot` USDC of a basket through `contract` (KoloCircles or KoloVault; both expose
 * minOutFloor). Pass the same client the transaction will be simulated against.
 */
export async function basketMinOuts(
  client: PublicClient,
  contract: Address,
  stockIdx: readonly number[],
  weightsBps: readonly number[],
  pot: bigint,
  haircutBps: bigint = QUOTE_HAIRCUT_BPS,
): Promise<MinOuts> {
  const parts = splitPot(pot, weightsBps);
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
      floor = (await client.readContract({
        address: contract,
        abi: koloCirclesAbi,
        functionName: "minOutFloor",
        args: [BigInt(stockIdx[i]), part],
      })) as bigint;
    } catch (e) {
      const c = classifyRevert(String((e as Error).message));
      return { ok: false, code: c.code, reason: `${stock.ticker}: ${c.reason}` };
    }
    const { result } = await client.simulateContract({
      address: BASE_MAINNET.AERO_METAQUOTER,
      abi: quoterAbi,
      functionName: "quoteExactInputSingleV3",
      args: [stock.pool, BASE_MAINNET.USDC, part, 0n],
      account: zeroAddress,
    });
    const minOut = (result[0] * (10_000n - haircutBps)) / 10_000n;
    if (minOut < floor) {
      return {
        ok: false,
        code: "dex-off-nav",
        reason: `${stock.ticker}: exchange price is more than 1% away from Coinbase's reference price. Waiting for it to come back in line.`,
      };
    }
    minOuts.push(minOut);
  }
  return { ok: true, minOuts };
}
