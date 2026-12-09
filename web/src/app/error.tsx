"use client";

import { useEffect } from "react";
import { Wordmark } from "@/components/Wordmark";
import { Button } from "@/components/ui";

const RELOADED_KEY = "kolo.chunkReload";

/** A tab opened before a new version shipped asks for script files that no longer exist. */
function isStaleBuild(error: unknown) {
  if (!(error instanceof Error)) return false;
  return error.name === "ChunkLoadError" || /Loading chunk|Failed to load chunk|dynamically imported module/i.test(error.message);
}

/**
 * Last-resort screen. Money is onchain, so a crash here never affects balances; say so. It deliberately doesn't use
 * AppShell: the shell reads the wallet and the chain, and if that is what broke, the error screen must still render.
 */
export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const stale = isStaleBuild(error);

  useEffect(() => {
    console.error("[kolo]", error);
    if (!stale) return;
    // Reload to pick up the new version, at most once a minute so a real failure can never loop.
    try {
      const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }, [error, stale]);

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-2 md:px-8 md:pt-6">
        <a href="/" aria-label="Kolo home">
          <Wordmark />
        </a>
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-16">
        <section className="w-full max-w-md rounded-2xl border border-line bg-card p-8 text-center shadow-[var(--k-shadow)]">
          <h1 className="text-[24px] leading-[1.15] font-semibold tracking-[-0.04em]">
            {stale ? "Kolo has been updated" : "Something went wrong on this screen"}
          </h1>
          <p className="mt-2 text-muted">
            {stale
              ? "Reload the page to get the latest version. Your money is safe: it lives on Base, not in this page."
              : "Your money is safe: it lives on Base, not in this page. Try again."}
          </p>
          <div className="mt-6">
            <Button
              onClick={() => {
                try {
                  sessionStorage.removeItem(RELOADED_KEY);
                } catch {}
                if (stale) window.location.reload();
                else retry();
              }}
            >
              {stale ? "Reload" : "Try again"}
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
