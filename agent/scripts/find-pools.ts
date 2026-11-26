// Day-1 spike, part B: discover which contracts (DEX pools/routers) move tokenized stocks,
// by scanning recent Transfer logs of each stock and classifying the counterparties.
import { createPublicClient, http, parseAbi, parseAbiItem, type Address } from "viem";
import { base } from "viem/chains";

const RPC = process.env.BASE_RPC_URL ?? "https://mainnet.base.org";
const client = createPublicClient({ chain: base, transport: http(RPC) });

const STOCKS: Record<string, Address> = {
  NVDAc: "0xb20000000000000000000078ee7ce2fE4908108C",
  AAPLc: "0xb200000000000000000000C2e324d24d7eEcd1fb",
  TSLAc: "0xb2000000000000000000001e800a7f5189430cD0",
};
const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const probe = parseAbi([
  "function token0() view returns (address)",
  "function token1() view returns (address)",
  "function factory() view returns (address)",
  "function tickSpacing() view returns (int24)",
  "function stable() view returns (bool)",
  "function fee() view returns (uint24)",
  "function symbol() view returns (string)",
]);

const SPAN = BigInt(process.env.SPAN ?? 9_000);
const CHUNKS = Number(process.env.CHUNKS ?? 8);

async function tryRead<T>(address: Address, functionName: string): Promise<T | undefined> {
  try {
    return (await client.readContract({ address, abi: probe, functionName: functionName as any })) as T;
  } catch {
    return undefined;
  }
}

async function main() {
  const head = await client.getBlockNumber();
  for (const [sym, token] of Object.entries(STOCKS)) {
    const counts = new Map<Address, number>();
    for (let i = 0; i < CHUNKS; i++) {
      const toBlock = head - SPAN * BigInt(i);
      const fromBlock = toBlock - SPAN + 1n;
      try {
        const logs = await client.getLogs({ address: token, event: transfer, fromBlock, toBlock });
        for (const l of logs) for (const a of [l.args.from!, l.args.to!]) counts.set(a, (counts.get(a) ?? 0) + 1);
      } catch (e) {
        console.log(sym, "getLogs failed", (e as Error).message.split("\n")[0]);
        break;
      }
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    console.log(`\n== ${sym}: ${counts.size} counterparties in ~${CHUNKS * Number(SPAN)} blocks`);
    for (const [addr, n] of top) {
      const code = await client.getCode({ address: addr });
      if (!code || code === "0x") {
        console.log(`  ${addr} x${n} EOA`);
        continue;
      }
      const [t0, t1, factory, ts, stable, fee] = await Promise.all([
        tryRead<Address>(addr, "token0"),
        tryRead<Address>(addr, "token1"),
        tryRead<Address>(addr, "factory"),
        tryRead<number>(addr, "tickSpacing"),
        tryRead<boolean>(addr, "stable"),
        tryRead<number>(addr, "fee"),
      ]);
      const s0 = t0 ? await tryRead<string>(t0, "symbol") : undefined;
      const s1 = t1 ? await tryRead<string>(t1, "symbol") : undefined;
      console.log(
        `  ${addr} x${n} contract code=${(code.length - 2) / 2}B` +
          (t0 ? ` POOL ${s0}/${s1} factory=${factory} tickSpacing=${ts} stable=${stable} fee=${fee}` : ""),
      );
    }
  }
}

main();
