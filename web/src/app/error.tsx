"use client";

import { useEffect } from "react";

const RELOADED_KEY = "kolo.chunkReload";

/** A tab opened before a new version shipped asks for script files that no longer exist. */
function isStaleBuild(error: Error) {
  return error.name === "ChunkLoadError" || /Loading chunk|Failed to load chunk|dynamically imported module/i.test(error.message);
}

/** Last-resort screen. Money is onchain, so a crash here never affects balances; say so. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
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
    <main className="mx-auto grid min-h-dvh max-w-[480px] place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl">{stale ? "Kolo has been updated" : "Something went wrong on this screen"}</h1>
        <p className="mt-2 text-muted">
          {stale
            ? "Reload the page to get the latest version. Your money is safe: it lives on Base, not in this page."
            : "Your money is safe: it lives on Base, not in this page. Try again."}
        </p>
        <button
          onClick={() => {
            try {
              sessionStorage.removeItem(RELOADED_KEY);
            } catch {}
            if (stale) window.location.reload();
            else reset();
          }}
          className="mt-8 rounded-full bg-night px-7 py-4 font-bold text-white"
        >
          {stale ? "Reload" : "Try again"}
        </button>
      </div>
    </main>
  );
}
