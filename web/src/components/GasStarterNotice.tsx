"use client";

import { useGasStarter } from "@/hooks/useGasStarter";
import { Notice, Spinner } from "./ui";

/**
 * Shown above every signed-in page while the agent adds network fee money to a new user's wallet (only while Kolo
 * can't pay network fees itself). Nothing shows when it isn't needed or the user has no USDC yet.
 */
export function GasStarterNotice({ className = "" }: { className?: string }) {
  const { status, retry } = useGasStarter();
  if (status === "requesting") {
    return (
      <Notice className={className}>
        <span className="flex items-start gap-2.5">
          <span className="mt-[3px] text-accent">
            <Spinner />
          </span>
          <span>Getting your account ready. Kolo is adding a few cents of network fee money to your wallet.</span>
        </span>
      </Notice>
    );
  }
  if (status === "error") {
    return (
      <Notice className={className}>
        <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span>Couldn&apos;t add network fee money. Try again in a minute.</span>
          <button type="button" onClick={retry} className="font-semibold text-accent underline-offset-4 hover:underline">
            Try again
          </button>
        </span>
      </Notice>
    );
  }
  return null;
}
