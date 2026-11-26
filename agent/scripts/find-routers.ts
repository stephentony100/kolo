// Day-1 spike, part C: which routers call swap() on the main stock pools?
import { createPublicClient, http, parseAbiItem, type Address } from "viem";
import { base } from "viem/chains";
const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL ?? "https://base-rpc.publicnode.com") });
const swap = parseAbiItem("event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)");
const POOLS: Address[] = ["0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC", "0x7A33000372f3F028f074182CCb9d16cBEEfBF920", "0xF5FCB9CDAFcE67d50AfEf298F88E709d2B946BA6"];
const head = await client.getBlockNumber();
for (const pool of POOLS) {
  const senders = new Map<string, number>();
  for (let i = 0n; i < 6n; i++) {
    const logs = await client.getLogs({ address: pool, event: swap, fromBlock: head - 8000n * (i + 1n) + 1n, toBlock: head - 8000n * i });
    for (const l of logs) senders.set(l.args.sender!, (senders.get(l.args.sender!) ?? 0) + 1);
  }
  console.log(pool, [...senders.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8));
}
