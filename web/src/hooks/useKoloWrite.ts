"use client";

import { useCallback } from "react";
import { useCapabilities, useChainId, useSendCalls } from "wagmi";
import type { Hex } from "viem";
import { requireDataSuffix } from "../lib/attribution";
import type { KoloCall } from "../lib/calls";

const PAYMASTER_URL = process.env.NEXT_PUBLIC_PAYMASTER_URL;

/**
 * THE only way Kolo sends transactions. Every write — single or batched — goes through here so the
 * ERC-8021 builder-code suffix is always attached (enforced by `pnpm --filter @kolo/web check:writes`).
 *
 * How the suffix is attached depends on the wallet:
 *  - Wallet advertises the `dataSuffix` capability (Base Account / Coinbase Wallet): pass it as a capability,
 *    so the wallet appends it to the outer tx / UserOperation calldata — the place attribution is read from.
 *  - Otherwise (plain EOA wallets): append it to each call's calldata. viem's EIP-5792 fallback to
 *    eth_sendTransaction drops capabilities, so the per-call suffix is what survives.
 * Gas is sponsored through the paymaster capability when NEXT_PUBLIC_PAYMASTER_URL is set.
 */
export function useKoloWrite() {
  const chainId = useChainId();
  const { data: capabilities } = useCapabilities({ chainId });
  const send = useSendCalls();

  const walletAppendsSuffix = Boolean(
    (capabilities as { dataSuffix?: { supported?: boolean } } | undefined)?.dataSuffix?.supported,
  );
  const atomicStatus = (capabilities as { atomic?: { status?: string } } | undefined)?.atomic?.status;
  const walletBatchesAtomically = atomicStatus === "supported" || atomicStatus === "ready";
  const walletSponsorsGas = Boolean(
    (capabilities as { paymasterService?: { supported?: boolean } } | undefined)?.paymasterService?.supported,
  );

  const write = useCallback(
    async (calls: readonly KoloCall[]) => {
      if (calls.length === 0) throw new Error("useKoloWrite: no calls");
      const suffix: Hex | undefined = requireDataSuffix();

      return send.mutateAsync({
        chainId,
        calls: calls.map((c) =>
          suffix && !walletAppendsSuffix ? { ...c, dataSuffix: suffix } : { ...c },
        ),
        capabilities: {
          ...(suffix && walletAppendsSuffix ? { dataSuffix: { value: suffix } } : {}),
          ...(PAYMASTER_URL && walletSponsorsGas ? { paymasterService: { url: PAYMASTER_URL } } : {}),
        },
        // approve + action must land together, or not at all, on wallets that can batch
        forceAtomic: walletBatchesAtomically && calls.length > 1 ? true : undefined,
        experimental_fallback: true,
      });
    },
    [chainId, send, walletAppendsSuffix, walletBatchesAtomically, walletSponsorsGas],
  );

  return { write, status: send.status, error: send.error, data: send.data, reset: send.reset };
}
