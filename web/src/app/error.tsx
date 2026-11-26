"use client";

import { useEffect } from "react";

/** Last-resort screen. Money is onchain, so a crash here never affects balances; say so. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[kolo]", error);
  }, [error]);
  return (
    <main className="mx-auto grid min-h-dvh max-w-[480px] place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-bold">Something went wrong on this screen</h1>
        <p className="mt-2 text-muted">Your money is safe: it lives on Base, not in this page. Try again.</p>
        <button onClick={reset} className="mt-8 rounded-2xl bg-adire-800 px-6 py-4 font-bold text-white">
          Try again
        </button>
      </div>
    </main>
  );
}
