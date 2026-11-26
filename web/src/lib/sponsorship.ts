import { decodeFunctionData, erc20Abi, parseAbi, type Address, type Hex } from "viem";
import { CONTRACTS } from "./chain";

// What the paymaster proxy (app/api/paymaster) agrees to sponsor. Pure, so it can be tested directly.
const MAX_SPONSORED_TRANSFER = 50_000_000n; // $50

const smartWalletAbi = parseAbi([
  "function execute(address target, uint256 value, bytes data)",
  "function executeBatch((address target, uint256 value, bytes data)[] calls)",
]);

export type Call = { target: Address; value: bigint; data: Hex };

/** The calls inside a smart-wallet user operation (execute / executeBatch). Trailing ERC-8021 bytes are ignored. */
export function decodeCalls(callData: Hex): Call[] | null {
  try {
    const d = decodeFunctionData({ abi: smartWalletAbi, data: callData });
    if (d.functionName === "execute") return [{ target: d.args[0], value: d.args[1], data: d.args[2] }];
    return d.args[0].map((c) => ({ target: c.target, value: c.value, data: c.data }));
  } catch {
    return null;
  }
}

/** Why a call is not sponsorable, or null if it is. */
export function rejectReason(c: Call): string | null {
  if (c.value !== 0n) return "calls that send ETH are not sponsored";
  const to = c.target.toLowerCase();
  const circles = CONTRACTS.circles.toLowerCase();
  const vault = CONTRACTS.vault.toLowerCase();
  if (to === circles || to === vault) return null;
  if (to === CONTRACTS.usdc.toLowerCase()) {
    try {
      const d = decodeFunctionData({ abi: erc20Abi, data: c.data });
      if (d.functionName === "approve") {
        const spender = (d.args[0] as Address).toLowerCase();
        return spender === circles || spender === vault ? null : "USDC approvals are only sponsored for Kolo contracts";
      }
      if (d.functionName === "transfer") {
        return (d.args[1] as bigint) <= MAX_SPONSORED_TRANSFER ? null : "transfer too large to sponsor";
      }
    } catch {}
    return "only USDC approve/transfer are sponsored";
  }
  return "target is not a Kolo contract";
}
