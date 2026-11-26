// Day-1 spike, part D: for every NAV-feed stock, find its USDC pool on Aero's CL factory,
// quote USDC -> stock at several sizes and compare the execution price to the Chainlink NAV.
import { createPublicClient, http, parseAbi, zeroAddress, formatUnits, type Address } from "viem";
import { base } from "viem/chains";

const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL ?? "https://base-rpc.publicnode.com") });

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Address;
const CL_FACTORY = "0x9CB220581b91b0C83223012FE69688b92aD07a76" as Address; // Aero CL factory (dromos-labs cl-base.json)
const METAQUOTER = "0x1dDfeC5058180C207F55BB77D95AcDd0d8227868" as Address; // dromos-labs cl-base.json
const TICK_SPACINGS = [1, 10, 50, 100, 200, 2000];
const SIZES_USDC = [10, 100, 1000];

const STOCKS: [string, Address, Address][] = [
  ["ANTc", "0xb20000000000000000000016e38FD364d271Ba28", "0xeEDc7412E991a3F2BD693eb2aC7fB0F27d4660dA"],
  ["CRCLc", "0xB20000000000000000000019f6E7C675b73C2e4D", "0x0231cF2635D1E17bB5c2462cc7504Ba1fBd61f33"],
  ["TSLAc", "0xb2000000000000000000001e800a7f5189430cD0", "0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4"],
  ["GOOGLc", "0xb2000000000000000000002D0BA3164cc74f58B7", "0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2"],
  ["SNDKc", "0xb200000000000000000000397293Cb8cda9a10c5", "0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA"],
  ["MSTRc", "0xb2000000000000000000004884b426556b92883d", "0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a"],
  ["INTCc", "0xB2000000000000000000004AFF16039bA04bdFBc", "0xAB657C39bac0D5886250D70849e2E3E008F2EECB"],
  ["NVDAc", "0xb20000000000000000000078ee7ce2fE4908108C", "0x04689a41629776563E6822F76f2e57D148d28513"],
  ["SPCXc", "0xb2000000000000000000007b9fcbd005511aCBd5", "0x6A634B235903C4ad6376892180d6fF8612e3Fa68"],
  ["METAc", "0xb2000000000000000000008bC8786B856E61707C", "0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D"],
  ["MSFTc", "0xB200000000000000000000Ab99cFa739E253872B", "0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c"],
  ["AAPLc", "0xb200000000000000000000C2e324d24d7eEcd1fb", "0x787f13dEa48Db0897CbCDD985de77809D837F988"],
  ["COINc", "0xb200000000000000000000c85a31389D71F3ecfb", "0x408e44f504A7371a345F03a73dDC96A4b48e8aa7"],
  ["AMZNc", "0xb200000000000000000000d9192b6B456483C2E8", "0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295"],
];

const factoryAbi = parseAbi(["function getPool(address tokenA, address tokenB, int24 tickSpacing) view returns (address)"]);
const poolAbi = parseAbi(["function liquidity() view returns (uint128)", "function fee() view returns (uint24)"]);
const erc20 = parseAbi(["function balanceOf(address) view returns (uint256)"]);
const quoterAbi = parseAbi([
  "function quoteExactInputSingleV3(address pool, address tokenIn, uint256 amountIn, uint160 sqrtPriceLimitX96) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed)",
]);
const feedAbi = parseAbi([
  "function latestRoundData() view returns (uint80, int256 answer, uint256, uint256 updatedAt, uint80)",
]);

const now = BigInt(Math.floor(Date.now() / 1000));
for (const [sym, token, feed] of STOCKS) {
  const [, answer, , updatedAt] = await client.readContract({ address: feed, abi: feedAbi, functionName: "latestRoundData" });
  const nav = Number(answer) / 1e8;
  const ageMin = Number(now - updatedAt) / 60;
  const pools: string[] = [];
  for (const ts of TICK_SPACINGS) {
    const pool = await client.readContract({ address: CL_FACTORY, abi: factoryAbi, functionName: "getPool", args: [USDC, token, ts] });
    if (pool === zeroAddress) continue;
    const [fee, usdcBal, stockBal] = await Promise.all([
      client.readContract({ address: pool, abi: poolAbi, functionName: "fee" }),
      client.readContract({ address: USDC, abi: erc20, functionName: "balanceOf", args: [pool] }),
      client.readContract({ address: token, abi: erc20, functionName: "balanceOf", args: [pool] }),
    ]);
    const tvl = Number(formatUnits(usdcBal, 6)) + Number(formatUnits(stockBal, 8)) * nav;
    const quotes: string[] = [];
    for (const size of SIZES_USDC) {
      try {
        const { result } = await client.simulateContract({
          address: METAQUOTER, abi: quoterAbi, functionName: "quoteExactInputSingleV3",
          args: [pool, USDC, BigInt(size * 1e6), 0n],
        });
        const out = Number(formatUnits(result[0], 8));
        const navValue = out * nav;
        const spreadBps = ((size - navValue) / size) * 10_000; // cost vs NAV, +ve = paying above NAV
        quotes.push(`$${size}->${out.toFixed(5)} (${spreadBps.toFixed(0)}bps)`);
      } catch (e) {
        quotes.push(`$${size}->ERR`);
      }
    }
    pools.push(`ts=${ts} ${pool} fee=${fee} tvl≈$${Math.round(tvl).toLocaleString()} ${quotes.join(" ")}`);
  }
  console.log(`${sym.padEnd(7)} nav=$${nav} age=${ageMin.toFixed(0)}m\n    ${pools.join("\n    ") || "NO USDC POOL on Aero CL factory"}`);
}
