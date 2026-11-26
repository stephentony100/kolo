"use client";

import { useCallback } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect } from "wagmi";
import type { Address } from "viem";
import { IS_LOCAL } from "./chain";
import { DEV_CONNECTED_KEY } from "./wagmi";

function rememberDev(on: boolean) {
  if (!IS_LOCAL) return;
  try {
    if (on) localStorage.setItem(DEV_CONNECTED_KEY, "1");
    else localStorage.removeItem(DEV_CONNECTED_KEY);
  } catch {}
}

/**
 * Auth behind one interface so an email/phone OTP embedded wallet can be added later (PROJECT_BRIEF §9)
 * without touching screens. Screens only ever call `useKoloAuth()`.
 */
export type KoloAuth = {
  status: "loading" | "signed-out" | "signed-in";
  address?: Address;
  /** Default path: passkey smart wallet ("Create account" / Face ID / fingerprint). */
  createAccount: () => Promise<void>;
  /** Secondary path: a wallet the user already has (Coinbase Wallet browser, injected). */
  useExistingWallet: () => Promise<void>;
  signOut: () => Promise<void>;
  pending: boolean;
  error?: Error | null;
};

export function useKoloAuth(): KoloAuth {
  const connection = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();

  const byId = useCallback((id: string) => connectors.find((c) => c.id === id || c.type === id), [connectors]);

  const createAccount = useCallback(async () => {
    const c = byId("baseAccount") ?? byId("mock") ?? connectors[0];
    if (c) await connect.mutateAsync({ connector: c });
    rememberDev(true);
  }, [byId, connect, connectors]);

  const useExistingWallet = useCallback(async () => {
    const c = byId("injected") ?? byId("mock") ?? connectors[0];
    if (c) await connect.mutateAsync({ connector: c });
    rememberDev(true);
  }, [byId, connect, connectors]);

  const signOut = useCallback(async () => {
    await disconnect.mutateAsync();
    rememberDev(false);
  }, [disconnect]);

  const status =
    connection.status === "connected"
      ? "signed-in"
      : connection.status === "connecting" || connection.status === "reconnecting"
        ? "loading"
        : "signed-out";

  return {
    status,
    address: connection.address,
    createAccount,
    useExistingWallet,
    signOut,
    pending: connect.isPending,
    error: connect.error,
  };
}
