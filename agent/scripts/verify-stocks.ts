// Verifies shared/src/stocks.ts against chain: pool tokens/factory/tickSpacing, feed decimals, token symbol.
import fs from "node:fs";
import { createPublicClient, http, parseAbi } from "viem";
import { base } from "viem/chains";
import { STOCKS, BASE_MAINNET } from "../../shared/src/index.ts";
const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL ?? "https://base-rpc.publicnode.com") });
const abi = parseAbi(["function token0() view returns (address)", "function token1() view returns (address)", "function factory() view returns (address)", "function tickSpacing() view returns (int24)", "function symbol() view returns (string)", "function decimals() view returns (uint8)"]);
let ok = true;
for (const s of STOCKS) {
  const [t0, t1, f, ts, sym, fd] = await Promise.all([
    client.readContract({ address: s.pool, abi, functionName: "token0" }),
    client.readContract({ address: s.pool, abi, functionName: "token1" }),
    client.readContract({ address: s.pool, abi, functionName: "factory" }),
    client.readContract({ address: s.pool, abi, functionName: "tickSpacing" }),
    client.readContract({ address: s.token, abi, functionName: "symbol" }),
    client.readContract({ address: s.navFeed, abi, functionName: "decimals" }),
  ]);
  const pair = [t0, t1].map((a) => a.toLowerCase()).sort().join();
  const want = [BASE_MAINNET.USDC, s.token].map((a) => a.toLowerCase()).sort().join();
  const good = pair === want && f === BASE_MAINNET.AERO_CL_FACTORY && ts === s.tickSpacing && sym === s.symbol && fd === 8;
  ok &&= good;
  console.log(good ? "OK  " : "FAIL", s.ticker, sym, f, ts, fd);
}
// contracts/script/BaseMainnet.sol must list exactly the same (token, feed, pool) triples
const sol = fs.readFileSync(new URL("../../contracts/script/BaseMainnet.sol", import.meta.url), "utf8");
const triples = [...sol.matchAll(/Listing\(\s*"(\w+)",\s*(0x[0-9a-fA-F]{40}),\s*(0x[0-9a-fA-F]{40}),\s*(0x[0-9a-fA-F]{40})/g)];
const solKey = triples.map((m) => [m[1], m[2], m[3], m[4]].join(":").toLowerCase()).sort().join();
const tsKey = STOCKS.map((s) => [s.ticker, s.token, s.navFeed, s.pool].join(":").toLowerCase()).sort().join();
const same = solKey === tsKey;
console.log(same ? "OK   BaseMainnet.sol matches shared/src/stocks.ts" : "FAIL BaseMainnet.sol differs from shared/src/stocks.ts");
process.exit(ok && same ? 0 : 1);
