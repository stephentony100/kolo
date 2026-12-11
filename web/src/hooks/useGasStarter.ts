"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useBalance } from "wagmi";
import type { Address } from "viem";
import { useKoloAuth } from "@/lib/auth";
import { AGENT_URL, GAS_SPONSORED, agentFetch } from "@/lib/chain";
import { useUsdcBalance } from "./useKolo";
import {
  GAS_STARTER_BUSY_RETRY_MS,
  GAS_STARTER_BUSY_TRIES,
  GAS_STARTER_THRESHOLD_WEI,
  GAS_STARTER_WAIT_MS,
  gasStarterEntry,
  gasStarterStatus,
  markAsked,
  needsGasStarter,
  phaseFromResponse,
  setGasStarterPhase,
  subscribeGasStarter,
  wasAsked,
  type GasStarterStatus,
} from "@/lib/gasStarter";

/** Asks the agent for network fee money. Lives outside React so a page change mid-request doesn't lose it. */
async function requestGasStarter(address: Address, attempt = 0): Promise<void> {
  setGasStarterPhase(address, "requesting");
  let res: Response;
  try {
    res = await agentFetch("/gas/request", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address }),
    });
  } catch {
    // Timed out or dropped. The agent waits for the transaction before answering, so it may still be sending:
    // watch the balance for a while before calling it a failure.
    setGasStarterPhase(address, "waiting");
    return;
  }
  const body: unknown = await res.json().catch(() => null);
  const next = phaseFromResponse(res.status, body);
  if (next === "retry") {
    if (attempt + 1 < GAS_STARTER_BUSY_TRIES) {
      setTimeout(() => void requestGasStarter(address, attempt + 1), GAS_STARTER_BUSY_RETRY_MS);
      return;
    }
    setGasStarterPhase(address, "error");
    return;
  }
  setGasStarterPhase(address, next);
}

/**
 * While Kolo can't pay network fees for users (GAS_SPONSORED off), a signed-in user with at least $1 of USDC and no
 * ETH gets a few cents of ETH from the agent, once per session. `requesting` covers asking and waiting for the ETH.
 */
export function useGasStarter(): { status: GasStarterStatus; retry: () => void } {
  const auth = useKoloAuth();
  const address = auth.status === "signed-in" ? auth.address : undefined;
  const enabled = !GAS_SPONSORED && Boolean(AGENT_URL) && Boolean(address);

  const entry = useSyncExternalStore(
    subscribeGasStarter,
    () => (address ? gasStarterEntry(address) : undefined),
    () => undefined,
  );
  const waiting = entry?.phase === "waiting";
  const { data: ethBalance } = useBalance({
    address,
    query: { enabled, refetchInterval: waiting ? 2_000 : 30_000 },
  });
  const { data: usdc } = useUsdcBalance(enabled ? address : undefined);
  const eth = ethBalance?.value;

  // Ask once per session per address, as soon as the balances say it's needed (e.g. right after adding money).
  useEffect(() => {
    if (!enabled || !address || entry || usdc === undefined || eth === undefined) return;
    if (!needsGasStarter(usdc, eth)) return;
    if (wasAsked(address)) return;
    markAsked(address); // before the request, so a second mounted copy can't ask too
    void requestGasStarter(address);
  }, [enabled, address, entry, usdc, eth]);

  // Sent: wait for the ETH to show up, or give up after a minute.
  useEffect(() => {
    if (!address || !entry || entry.phase !== "waiting") return;
    if (eth !== undefined && eth >= GAS_STARTER_THRESHOLD_WEI) {
      setGasStarterPhase(address, "ready");
      return;
    }
    const t = setTimeout(() => setGasStarterPhase(address, "error"), Math.max(entry.since + GAS_STARTER_WAIT_MS - Date.now(), 0));
    return () => clearTimeout(t);
  }, [address, entry, eth]);

  const retry = useCallback(() => {
    if (address) void requestGasStarter(address);
  }, [address]);

  return { status: gasStarterStatus(enabled, entry?.phase, usdc, eth), retry };
}
