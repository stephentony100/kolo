import { encodeFunctionData, erc20Abi, type Address, type Hex } from "viem";

/** One call inside a batch. Build these with the helpers below and send them with `useKoloWrite`. */
export type KoloCall = { to: Address; data: Hex; value?: bigint };

/**
 * Exact-amount approval, always batched in front of the action that spends it — never infinite.
 * e.g. write([approveExact(USDC, circles, contribution), contributeCall])
 */
export function approveExact(token: Address, spender: Address, amount: bigint): KoloCall {
  return { to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, amount] }) };
}

