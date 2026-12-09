"use client";

import type { StockQuote } from "@/hooks/useKolo";
import { PriceStatus } from "./PriceStatus";
import { StockMark } from "./ui";

/** Pick up to `max` stocks; each row shows whether its price is fresh enough to buy right now. */
export function StockPicker({
  quotes,
  now,
  picked,
  onChange,
  max = 4,
}: {
  quotes: StockQuote[];
  now: number;
  picked: number[];
  onChange: (next: number[]) => void;
  max?: number;
}) {
  function toggle(i: number) {
    if (picked.includes(i)) onChange(picked.filter((x) => x !== i));
    else if (max === 1) onChange([i]);
    else if (picked.length < max) onChange([...picked, i]);
  }
  return (
    <ul className="divide-y divide-line2 overflow-hidden rounded-xl border border-line bg-card md:grid md:grid-cols-2 md:gap-px md:divide-y-0 md:bg-line2">
      {quotes.map((q) => {
        const on = picked.includes(q.index);
        const full = !on && max > 1 && picked.length >= max;
        return (
          <li key={q.token} className="md:bg-card md:last:odd:col-span-2">
            <button
              type="button"
              onClick={() => toggle(q.index)}
              aria-pressed={on}
              aria-disabled={full || undefined}
              className={`flex h-full w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 ${
                on ? "bg-accent-soft" : "hover:bg-bg2"
              } ${full ? "opacity-55" : ""}`}
            >
              <StockMark ticker={q.ticker} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate font-semibold">{q.name}</span>
                  <span className="font-mono text-[11px] text-faint">{q.ticker}</span>
                </span>
                <PriceStatus quote={q} now={now} />
              </span>
              <span
                className={`grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors duration-150 ${
                  on ? "border-accent bg-accent text-btn-ink" : "border-line"
                }`}
                aria-hidden
              >
                {on && (
                  <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Equal weights in basis points, remainder on the last entry (sums to exactly 10,000). */
export function equalWeights(n: number): number[] {
  if (n === 0) return [];
  const base = Math.floor(10_000 / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? 10_000 - base * (n - 1) : base));
}
