// Executor step for one circle (seed of the agent's round job):
//   - round due and not executed  -> executeRound
//   - round past grace, not final -> finalizeRound
// minOuts = Aero Metaquoter quote minus 10 bps, and must clear the contract's NAV floor; otherwise wait.
//   node scripts/run-round.ts <circleId>            (local fork: executor = anvil account 1, unlocked)
import fs from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, zeroAddress, type Address } from "viem";
import { base } from "viem/chains";
import { BASE_MAINNET, STOCKS, koloCirclesAbi } from "../../shared/src/index.ts";

const RPC = process.env.LOCAL_RPC_URL ?? "http://127.0.0.1:8545";
const deployment = JSON.parse(fs.readFileSync(new URL("../../shared/deployments/local.json", import.meta.url), "utf8"));
const CIRCLES = deployment.circles as Address;
const EXECUTOR = deployment.executor as Address;
const pub = createPublicClient({ chain: base, transport: http(RPC) });
const wallet = createWalletClient({ chain: base, transport: http(RPC), account: EXECUTOR }); // unlocked on anvil

const quoterAbi = parseAbi([
  "function quoteExactInputSingleV3(address pool, address tokenIn, uint256 amountIn, uint160 sqrtPriceLimitX96) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed)",
]);
const GRACE = 48n * 3600n;
// Aero's dynamic-fee hook reverts with "IG" when gasleft() is below what its price tape needs, and plain
// estimation lands just under that. Always send swaps with headroom over the estimate.
const GAS_BUFFER_PCT = 150n;
async function send(functionName: "executeRound" | "finalizeRound", args: readonly [bigint, number, bigint[]]) {
  const est = await pub.estimateContractGas({ address: CIRCLES, abi: koloCirclesAbi, functionName, args, account: EXECUTOR });
  const hash = await wallet.writeContract({ address: CIRCLES, abi: koloCirclesAbi, functionName, args, gas: (est * GAS_BUFFER_PCT) / 100n });
  return { hash, receipt: await pub.waitForTransactionReceipt({ hash }) };
}
const QUOTE_HAIRCUT_BPS = 10n;

async function minOuts(id: bigint, pot: bigint): Promise<bigint[] | string> {
  const [idx, w] = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "getBasket", args: [id] });
  const out: bigint[] = [];
  let spent = 0n;
  for (let i = 0; i < idx.length; i++) {
    const part = i === idx.length - 1 ? pot - spent : (pot * BigInt(w[i])) / 10_000n;
    spent += part;
    if (part === 0n) {
      out.push(0n);
      continue;
    }
    const stock = STOCKS[idx[i]];
    const floor = await pub
      .readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "minOutFloor", args: [BigInt(idx[i]), part] })
      .catch((e: Error) => e);
    if (floor instanceof Error) return `${stock.ticker}: waiting (${floor.message.split("\n")[0]})`;
    const { result } = await pub.simulateContract({
      address: BASE_MAINNET.AERO_METAQUOTER,
      abi: quoterAbi,
      functionName: "quoteExactInputSingleV3",
      args: [stock.pool, BASE_MAINNET.USDC, part, 0n],
      account: zeroAddress,
    });
    const m = (result[0] * (10_000n - QUOTE_HAIRCUT_BPS)) / 10_000n;
    if (m < floor) return `${stock.ticker}: DEX price worse than NAV floor (quote ${m} < floor ${floor}), waiting`;
    out.push(m);
  }
  return out;
}

const id = BigInt(process.argv[2] ?? 1);
const c = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "getCircle", args: [id] });
const now = (await pub.getBlock()).timestamp;
const r = c.nextRound;

if (r > 0) {
  const prev = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "getRound", args: [id, BigInt(r - 1)] });
  const dl = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "deadline", args: [id, BigInt(r - 1)] });
  if (!prev.finalized && now >= dl + GRACE) {
    // pot = late payments + deposits that will cover missed members
    const ms = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "getMembers", args: [id] });
    let cover = 0n;
    for (const m of ms) {
      const paid = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "hasPaid", args: [id, BigInt(r - 1), m] });
      const mem = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "getMember", args: [id, m] });
      if (!paid && mem.deposit >= c.contribution) cover += c.contribution;
    }
    const mo = await minOuts(id, prev.pending + cover);
    if (typeof mo === "string") console.log(`finalize round ${r}: ${mo}`);
    else {
      const { hash, receipt } = await send("finalizeRound", [id, r - 1, mo]);
      console.log(`finalized round ${r}: status ${receipt.status} (${hash})`);
    }
  }
}

if (r < c.rounds) {
  const dl = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "deadline", args: [id, BigInt(r)] });
  const rd = await pub.readContract({ address: CIRCLES, abi: koloCirclesAbi, functionName: "getRound", args: [id, BigInt(r)] });
  if (now < dl) console.log(`round ${r + 1}: not due until ${new Date(Number(dl) * 1000).toISOString()}`);
  else {
    const mo = await minOuts(id, rd.pending);
    if (typeof mo === "string") console.log(`execute round ${r + 1}: ${mo}`);
    else {
      const { hash, receipt } = await send("executeRound", [id, r, mo]);
      console.log(`executed round ${r + 1}: pot ${Number(rd.pending) / 1e6} USDC, minOuts ${mo.join(",")}, status ${receipt.status}, gas ${receipt.gasUsed} (${hash})`);
    }
  }
}
