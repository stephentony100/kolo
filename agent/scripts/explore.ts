// Day-1 spike, part A: read-only onchain exploration against live Base mainnet.
// Run: node agent/scripts/explore.ts   (Node >= 23.6 strips TS types natively)
import { createPublicClient, http, parseAbi, keccak256, toHex, getAddress, type Address } from "viem";
import { base } from "viem/chains";

const RPC = process.env.BASE_RPC_URL ?? "https://mainnet.base.org";
const client = createPublicClient({ chain: base, transport: http(RPC), batch: { multicall: true } });

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Address;
const ORACLE_REGISTRY = "0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD" as Address;
const POLICY_REGISTRY = "0x8453000000000000000000000000000000000002" as Address;

// From GET https://api.coinbase.com/v1/tokenized-stocks/nav-feeds (2026-11-25)
const FEEDS: [Address, Address][] = [
  ["0xb20000000000000000000016e38FD364d271Ba28", "0xeEDc7412E991a3F2BD693eb2aC7fB0F27d4660dA"],
  ["0xB20000000000000000000019f6E7C675b73C2e4D", "0x0231cF2635D1E17bB5c2462cc7504Ba1fBd61f33"],
  ["0xb2000000000000000000001e800a7f5189430cD0", "0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4"],
  ["0xb2000000000000000000002D0BA3164cc74f58B7", "0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2"],
  ["0xb200000000000000000000397293Cb8cda9a10c5", "0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA"],
  ["0xb2000000000000000000004884b426556b92883d", "0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a"],
  ["0xB2000000000000000000004AFF16039bA04bdFBc", "0xAB657C39bac0D5886250D70849e2E3E008F2EECB"],
  ["0xb20000000000000000000078ee7ce2fE4908108C", "0x04689a41629776563E6822F76f2e57D148d28513"],
  ["0xb2000000000000000000007b9fcbd005511aCBd5", "0x6A634B235903C4ad6376892180d6fF8612e3Fa68"],
  ["0xb2000000000000000000008bC8786B856E61707C", "0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D"],
  ["0xB200000000000000000000Ab99cFa739E253872B", "0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c"],
  ["0xb200000000000000000000C2e324d24d7eEcd1fb", "0x787f13dEa48Db0897CbCDD985de77809D837F988"],
  ["0xb200000000000000000000c85a31389D71F3ecfb", "0x408e44f504A7371a345F03a73dDC96A4b48e8aa7"],
  ["0xb200000000000000000000d9192b6B456483C2E8", "0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295"],
];

const b20 = parseAbi([
  "function symbol() view returns (string)",
  "function name() view returns (string)",
  "function decimals() view returns (uint8)",
  "function uiMultiplier() view returns (uint256)",
  "function policyId(bytes32 scope) view returns (uint64)",
  "function balanceOf(address) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
]);
const registry = parseAbi([
  "function policyExists(uint64 policyId) view returns (bool)",
  "function isAuthorized(uint64 policyId, address account) view returns (bool)",
]);
const feedAbi = parseAbi([
  "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
  "function description() view returns (string)",
]);

const scope = (s: string) => keccak256(toHex(s));
const SCOPES = ["TRANSFER_SENDER_POLICY", "TRANSFER_RECEIVER_POLICY", "TRANSFER_EXECUTOR_POLICY"] as const;
// A fresh address that has never existed, standing in for a newly deployed KoloCircle contract.
const FRESH = getAddress("0x" + keccak256(toHex("kolo-fresh-contract")).slice(26));

async function main() {
  const now = BigInt(Math.floor(Date.now() / 1000));
  console.log("block", await client.getBlockNumber(), "rpc", RPC, "fresh addr", FRESH);

  for (const [addr, name] of [[USDC, "USDC"], [ORACLE_REGISTRY, "OracleRegistry"], [POLICY_REGISTRY, "PolicyRegistry"]] as const) {
    const code = await client.getCode({ address: addr });
    console.log(`${name} ${addr} codeSize=${code ? (code.length - 2) / 2 : 0}`);
  }

  for (const [token, feed] of FEEDS) {
    try {
      const [symbol, decimals, mult] = await Promise.all([
        client.readContract({ address: token, abi: b20, functionName: "symbol" }),
        client.readContract({ address: token, abi: b20, functionName: "decimals" }),
        client.readContract({ address: token, abi: b20, functionName: "uiMultiplier" }),
      ]);
      const policies = await Promise.all(
        SCOPES.map(async (s) => {
          const id = await client.readContract({ address: token, abi: b20, functionName: "policyId", args: [scope(s)] });
          const exists = await client.readContract({ address: POLICY_REGISTRY, abi: registry, functionName: "policyExists", args: [id] });
          const auth = await client.readContract({ address: POLICY_REGISTRY, abi: registry, functionName: "isAuthorized", args: [id, FRESH] });
          return `${s.split("_")[1]}:id=${id},exists=${exists},freshAuth=${auth}`;
        }),
      );
      const [rd, fdec, desc] = await Promise.all([
        client.readContract({ address: feed, abi: feedAbi, functionName: "latestRoundData" }),
        client.readContract({ address: feed, abi: feedAbi, functionName: "decimals" }),
        client.readContract({ address: feed, abi: feedAbi, functionName: "description" }),
      ]);
      const price = Number(rd[1]) / 10 ** fdec;
      const ageMin = Number(now - rd[3]) / 60;
      console.log(
        `${symbol.padEnd(7)} dec=${decimals} mult=${Number(mult) / 1e18} | feed "${desc}" dec=${fdec} price=${price} age=${ageMin.toFixed(1)}min | ${policies.join(" ")}`,
      );
    } catch (e) {
      console.log(token, "ERROR", (e as Error).message.split("\n")[0]);
    }
  }
}

main();
