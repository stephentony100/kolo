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
    <ul className="mt-3 divide-y divide-line rounded-3xl bg-white">
      {quotes.map((q) => {
        const on = picked.includes(q.index);
        return (
          <li key={q.token}>
            <button
              type="button"
              onClick={() => toggle(q.index)}
              aria-pressed={on}
              className="flex w-full items-center gap-3 px-4 py-3 text-left"
            >
              <StockMark ticker={q.ticker} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{q.name}</span>
                <PriceStatus quote={q} now={now} />
              </span>
              <span
                className={`grid size-6 place-items-center rounded-full border-2 ${on ? "border-adire-800 bg-adire-800 text-white" : "border-line"}`}
                aria-hidden
              >
                {on && "✓"}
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
