"use client";

import type { StockQuote } from "@/hooks/useKolo";
import { relative } from "@/lib/format";

/**
 * Explains whether buys can happen right now. Feeds run 24/5; we only trade on a fresh, unpaused price.
 */
export function priceState(q: StockQuote, now: number): { tone: "live" | "waiting" | "paused" | "loading"; label: string } {
  if (q.updatedAt === undefined) return { tone: "loading", label: "Checking the latest price" };
  if (q.oraclePaused) return { tone: "paused", label: "Paused for a corporate action. Buys wait until it clears." };
  if (!q.fresh)
    return { tone: "waiting", label: "US market closed. Buys wait for a fresh price." };
  const age = now - q.updatedAt;
  if (age < 2 * 3600) return { tone: "live", label: `Price updated ${relative(q.updatedAt, now)}` };
  return { tone: "live", label: `Last price ${relative(q.updatedAt, now)}. Still within limits.` };
}

/**
 * The dot is never green or gold (those mean paid and money arriving): a solid indigo dot when buys can happen, a
 * hollow ring when they wait. The label carries the detail.
 */
export function PriceStatus({ quote, now }: { quote: StockQuote; now: number }) {
  const s = priceState(quote, now);
  const dot =
    s.tone === "live"
      ? "bg-accent shadow-[0_0_0_3px_var(--k-accent-soft)]"
      : s.tone === "loading"
        ? "bg-line animate-pulse"
        : "border-[1.5px] border-muted";
  return (
    <span className="inline-flex items-start gap-2 text-[14px] leading-5 text-muted">
      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${dot}`} aria-hidden />
      <span>{s.label}</span>
    </span>
  );
}
