import type { Address, PublicClient } from "viem";
import { basketMinOuts as shared, type MinOuts } from "../../shared/src/pricing.ts";
import { config } from "./config.ts";
import { publicClient } from "./chain.ts";

export type { MinOuts };

/** Agent wrapper: the shared NAV-aware quote against the agent's RPC with its configured haircut. */
export function basketMinOuts(contract: Address, stockIdx: readonly number[], weightsBps: readonly number[], pot: bigint) {
  return shared(publicClient as PublicClient, contract, stockIdx, weightsBps, pot, config.quoteHaircutBps);
}
