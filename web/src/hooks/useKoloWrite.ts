"use client";

import { useCallback } from "react";
import { useCapabilities, useChainId, useConfig, useSendCalls } from "wagmi";
import { sendTransaction, waitForTransactionReceipt } from "wagmi/actions";
import { concat, type Hex, type TransactionReceipt } from "viem";
import { requireDataSuffix } from "../lib/attribution";
import type { KoloCall } from "../lib/calls";
import { paymasterProxyUrl } from "../lib/chain";

/**
 * THE only way Kolo sends transactions. Every write — single or batched — goes through here so the
 * ERC-8021 builder-code suffix is always attached (enforced by `pnpm --filter @kolo/web check:writes`).
 *
 * How the suffix is attached depends on the wallet:
 *  - Wallet advertises the `dataSuffix` capability (Base Account / Coinbase Wallet): pass it as a capability,
 *    so the wallet appends it to the outer tx / UserOperation calldata — the place attribution is read from.
 *  - Otherwise (plain EOA wallets): append it to each call's calldata. viem's EIP-5792 fallback to
 *    eth_sendTransaction drops capabilities, so the per-call suffix is what survives.
 * Gas is sponsored through our /api/paymaster proxy (paymaster capability) when NEXT_PUBLIC_SPONSORED=1.
 *
 * Wallets that can't batch atomically get the steps one at a time, each sent only after the previous one is
 * mined. Sent back to back, the second step's gas estimate runs before the first lands (e.g. "join" before its
 * "approve") and reverts, so the wallet fails or picks a gas limit no block can hold.
 */
export type KoloWriteResult = { id: string } | { receipts: TransactionReceipt[] };

export function useKoloWrite() {
  const chainId = useChainId();
  const { data: capabilities } = useCapabilities({ chainId });
  const send = useSendCalls();
  const config = useConfig();

  const walletAppendsSuffix = Boolean(
    (capabilities as { dataSuffix?: { supported?: boolean } } | undefined)?.dataSuffix?.supported,
  );
  const atomicStatus = (capabilities as { atomic?: { status?: string } } | undefined)?.atomic?.status;
  const walletBatchesAtomically = atomicStatus === "supported" || atomicStatus === "ready";
  const walletSponsorsGas = Boolean(
    (capabilities as { paymasterService?: { supported?: boolean } } | undefined)?.paymasterService?.supported,
  );

  const write = useCallback(
    async (calls: readonly KoloCall[]): Promise<KoloWriteResult> => {
      if (calls.length === 0) throw new Error("useKoloWrite: no calls");
      const suffix: Hex | undefined = requireDataSuffix();
      const paymaster = paymasterProxyUrl();

      if (!walletBatchesAtomically && calls.length > 1) {
        const receipts: TransactionReceipt[] = [];
        for (const c of calls) {
          const hash = await sendTransaction(config, {
            chainId,
            to: c.to,
            data: suffix ? concat([c.data, suffix]) : c.data,
            value: c.value,
          });
          const receipt = await waitForTransactionReceipt(config, { hash, timeout: 120_000 });
          receipts.push(receipt);
          if (receipt.status !== "success") break; // never send later steps after one failed
        }
        return { receipts };
      }

      return send.mutateAsync({
        chainId,
        calls: calls.map((c) =>
          suffix && !walletAppendsSuffix ? { ...c, dataSuffix: suffix } : { ...c },
        ),
        capabilities: {
          ...(suffix && walletAppendsSuffix ? { dataSuffix: { value: suffix } } : {}),
          ...(paymaster && walletSponsorsGas ? { paymasterService: { url: paymaster } } : {}),
        },
        // approve + action must land together, or not at all, on wallets that can batch
        forceAtomic: walletBatchesAtomically && calls.length > 1 ? true : undefined,
        experimental_fallback: true,
      });
    },
    [chainId, config, send, walletAppendsSuffix, walletBatchesAtomically, walletSponsorsGas],
  );

  return { write, status: send.status, error: send.error, data: send.data, reset: send.reset };
}
