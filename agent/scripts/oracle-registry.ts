// Day-1 spike, part F: oracle registry pause flag + multiplier per stock (feeds freeze when paused=true).
import { createPublicClient, http, parseAbi, type Address } from "viem";
import { base } from "viem/chains";
const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL ?? "https://base-rpc.publicnode.com") });
const REG = "0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD" as Address;
const abi = parseAbi(["function getOracleParams(address token) view returns (uint256 multiplier, bool paused)", "function uiMultiplier() view returns (uint256)"]);
for (const [s, t] of [["NVDAc", "0xb20000000000000000000078ee7ce2fE4908108C"], ["AAPLc", "0xb200000000000000000000C2e324d24d7eEcd1fb"], ["SNDKc", "0xb200000000000000000000397293Cb8cda9a10c5"], ["GOOGLc", "0xb2000000000000000000002D0BA3164cc74f58B7"]] as [string, Address][]) {
  const [m, p] = await client.readContract({ address: REG, abi, functionName: "getOracleParams", args: [t] });
  const ui = await client.readContract({ address: t, abi, functionName: "uiMultiplier" });
  console.log(s, "registry mult", Number(m) / 1e18, "paused", p, "| token uiMultiplier", Number(ui) / 1e18, m === ui ? "MATCH" : "DIFF");
}
