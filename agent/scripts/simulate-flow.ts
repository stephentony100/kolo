// Day-1 spike, part E: simulate the full Kolo money flow against live Base mainnet state
// with eth_simulateV1 (state carries across calls). Stand-in for the Foundry fork test.
//
//   1. A USDC holder funds a fresh "Kolo contract" address (given dummy bytecode via state override)
//   2. The contract approves the Aero SwapRouter and swaps USDC -> NVDAc (recipient = itself)
//   3. The contract transfers the NVDAc to a fresh recipient EOA
//   4. The recipient transfers it onward (proves the received tokens are freely movable)
import { createPublicClient, http, parseAbi, encodeFunctionData, decodeFunctionResult, keccak256, toHex, getAddress, formatUnits, type Address } from "viem";
import { base } from "viem/chains";

const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL ?? "https://base-rpc.publicnode.com") });

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Address;
const NVDA = "0xb20000000000000000000078ee7ce2fE4908108C" as Address;
const ROUTER = "0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418" as Address; // Aero SwapRouter (dromos-labs cl-base.json)
const USDC_SOURCE = "0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC" as Address; // USDC/NVDAc pool: any USDC holder works for a simulation
const addr = (s: string) => getAddress("0x" + keccak256(toHex(s)).slice(26));
const KOLO = addr("kolo-sim-contract");
const RECIPIENT = addr("kolo-sim-recipient");
const ONWARD = addr("kolo-sim-onward");

const erc20 = parseAbi([
  "function transfer(address to, uint256 amount) returns (bool)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address) view returns (uint256)",
  "function balanceOfUI(address) view returns (uint256)",
]);
const routerAbi = parseAbi([
  "struct ExactInputSingleParams { address tokenIn; address tokenOut; int24 tickSpacing; address recipient; uint256 deadline; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }",
  "function exactInputSingle(ExactInputSingleParams params) payable returns (uint256 amountOut)",
]);

const AMOUNT_IN = 100_000_000n; // 100 USDC
const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
const call = (from: Address, to: Address, data: `0x${string}`) => ({ from, to, data, gas: 3_000_000n });
const bal = (token: Address, who: Address) => call(KOLO, token, encodeFunctionData({ abi: erc20, functionName: "balanceOf", args: [who] }));

const calls = [
  call(USDC_SOURCE, USDC, encodeFunctionData({ abi: erc20, functionName: "transfer", args: [KOLO, AMOUNT_IN] })),
  call(KOLO, USDC, encodeFunctionData({ abi: erc20, functionName: "approve", args: [ROUTER, AMOUNT_IN] })),
  call(KOLO, ROUTER, encodeFunctionData({
    abi: routerAbi, functionName: "exactInputSingle",
    args: [{ tokenIn: USDC, tokenOut: NVDA, tickSpacing: 10, recipient: KOLO, deadline, amountIn: AMOUNT_IN, amountOutMinimum: 1n, sqrtPriceLimitX96: 0n }],
  })),
  bal(NVDA, KOLO),
  // transfer is filled in after we know the swap output; use a placeholder of 1 raw unit first
];

const { result: head } = { result: await client.getBlockNumber() };
console.log("block", head, "KOLO", KOLO, "RECIPIENT", RECIPIENT);

async function simulate(extra: ReturnType<typeof call>[]) {
  const res: any = await client.request({
    method: "eth_simulateV1" as any,
    params: [
      {
        blockStateCalls: [
          { stateOverrides: { [KOLO]: { code: "0x00" } }, calls: [...calls, ...extra] },
        ],
        validation: false,
        traceTransfers: false,
      },
      "latest",
    ] as any,
  });
  return res[0].calls as { status: string; returnData: `0x${string}`; error?: { message: string }; gasUsed: string }[];
}

// Pass 1: learn swap output
const r1 = await simulate([]);
r1.forEach((c, i) => console.log(`call ${i}: status=${c.status} gas=${parseInt(c.gasUsed, 16)} ${c.error?.message ?? ""}`));
const out = decodeFunctionResult({ abi: routerAbi, functionName: "exactInputSingle", data: r1[2].returnData });
console.log(`swap: 100 USDC -> ${formatUnits(out, 8)} NVDAc (raw ${out})`);

// Pass 2: full flow incl. contract -> recipient -> onward transfers
const r2 = await simulate([
  call(KOLO, NVDA, encodeFunctionData({ abi: erc20, functionName: "transfer", args: [RECIPIENT, out] })),
  call(RECIPIENT, NVDA, encodeFunctionData({ abi: erc20, functionName: "transfer", args: [ONWARD, out / 2n] })),
  bal(NVDA, KOLO),
  bal(NVDA, RECIPIENT),
  bal(NVDA, ONWARD),
  call(KOLO, NVDA, encodeFunctionData({ abi: erc20, functionName: "balanceOfUI", args: [ONWARD] })),
]);
const labels = ["fund KOLO with USDC", "KOLO approve router", "KOLO swap USDC->NVDAc", "bal KOLO", "KOLO -> RECIPIENT transfer", "RECIPIENT -> ONWARD transfer", "bal KOLO", "bal RECIPIENT", "bal ONWARD", "balanceOfUI ONWARD"];
r2.forEach((c, i) => {
  const isBal = labels[i].startsWith("bal");
  const v = isBal ? ` = ${formatUnits(BigInt(c.returnData), 8)}` : "";
  console.log(`${labels[i].padEnd(30)} status=${c.status}${v} ${c.error?.message ?? ""}`);
});
