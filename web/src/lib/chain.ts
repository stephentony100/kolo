import { base } from "viem/chains";
import { defineChain } from "viem";
import type { Address } from "viem";
import { BASE_MAINNET } from "@kolo/shared";

/** "local" = anvil fork of Base mainnet (agent/scripts/dev-chain.ts); "mainnet" = Base. Same chain id. */
export const CHAIN_MODE = (process.env.NEXT_PUBLIC_CHAIN ?? "mainnet") as "local" | "mainnet";
export const IS_LOCAL = CHAIN_MODE === "local";
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://mainnet.base.org";
// On the local fork the chain definition itself must point at anvil: wagmi's mock wallet sends
// transactions to chain.rpcUrls.default, not to the configured transport.
export const chain = IS_LOCAL ? defineChain({ ...base, rpcUrls: { default: { http: [RPC_URL] } } }) : base;

function addr(v: string | undefined, name: string): Address {
  if (!v || !/^0x[0-9a-fA-F]{40}$/.test(v)) {
    if (typeof window !== "undefined") console.error(`[kolo] ${name} is not set`);
    return "0x0000000000000000000000000000000000000000";
  }
  return v as Address;
}

export const CONTRACTS = {
  circles: addr(process.env.NEXT_PUBLIC_CIRCLES_ADDRESS, "NEXT_PUBLIC_CIRCLES_ADDRESS"),
  vault: addr(process.env.NEXT_PUBLIC_VAULT_ADDRESS, "NEXT_PUBLIC_VAULT_ADDRESS"),
  usdc: BASE_MAINNET.USDC,
} as const;

/** Kolo agent API (index, stats, push subscriptions). */
export const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL ?? "";

/** How long to wait on the agent before giving up (and, where there is one, falling back to reading the chain). */
export const AGENT_TIMEOUT_MS = 4000;

/** fetch() against the agent API, aborted after AGENT_TIMEOUT_MS so a hung agent never blocks the UI. */
export function agentFetch(path: string, init?: RequestInit): Promise<Response> {
  // AbortSignal.timeout is iOS 16+; older browsers just wait on the plain fetch.
  const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(AGENT_TIMEOUT_MS) : undefined;
  return fetch(`${AGENT_URL}${path}`, { ...init, signal });
}

/** Whether Kolo pays the gas (the paymaster is on). Only then may the UI say "No gas fees". */
export const GAS_SPONSORED = process.env.NEXT_PUBLIC_SPONSORED === "1";

/**
 * Gas sponsorship goes through our own /api/paymaster proxy (the CDP URL never reaches the browser).
 * Absolute URL because the Base Account popup calls it from keys.coinbase.com.
 */
export function paymasterProxyUrl(): string | undefined {
  if (process.env.NEXT_PUBLIC_SPONSORED !== "1" || typeof window === "undefined") return undefined;
  return `${window.location.origin}/api/paymaster`;
}

export const DEPLOY_BLOCK = BigInt(process.env.NEXT_PUBLIC_DEPLOY_BLOCK ?? "0");

export const basescanTx = (hash: string) => `https://basescan.org/tx/${hash}`;
export const basescanAddress = (a: string) => `https://basescan.org/address/${a}`;
