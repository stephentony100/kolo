"use client";

import type { Address } from "viem";
import { StockMark } from "@/components/ui";
import { shortAddress } from "@/lib/format";
import { useStocks, type CircleView, type useCircleDetail } from "@/hooks/useKolo";

export type Detail = ReturnType<typeof useCircleDetail>;

export const GRACE = 48 * 3600;

export function same(a?: string, b?: string) {
  return Boolean(a && b && a.toLowerCase() === b.toLowerCase());
}

export function memberLabel(a: Address, me?: Address) {
  return same(a, me) ? "You" : shortAddress(a);
}

/** "weekly" / "every 2 weeks" for the meta line. */
export function every(period: number): string {
  const days = Math.round(period / 86400);
  return days === 7 ? "weekly" : days % 7 === 0 ? `every ${days / 7} weeks` : `every ${days} days`;
}

export function useTerms(circle: CircleView) {
  const { quotes } = useStocks();
  const freq = circle.period === 7 * 86400 ? "a week" : `every ${circle.period / (7 * 86400)} weeks`;
  const deposit = circle.contribution * BigInt(circle.depositRounds);
  const basket = circle.basket.map((b) => ({ ...b, quote: quotes[b.stockIdx] }));
  const size = circle.status === 1 ? circle.maxMembers : circle.rounds;
  const pot = circle.contribution * BigInt(size);
  return { freq, deposit, basket, pot };
}

/** A member's avatar: the dawn gradient, turned a little per member so rows are easy to tell apart. */
export function Avatar({ index, size = 24 }: { index: number; size?: number }) {
  return (
    <span
      aria-hidden
      className="shrink-0 rounded-full bg-[conic-gradient(from_200deg,#2e3a9e,#7a63b0,#f3c9a6,#2e3a9e)]"
      style={{ width: size, height: size, filter: index ? `hue-rotate(${(index * 80) % 360}deg)` : undefined }}
    />
  );
}

/** "50% NVDA" chips with each company's logo. */
export function BasketChips({ circle }: { circle: CircleView }) {
  const { basket } = useTerms(circle);
  return (
    <>
      {basket.map((b) => (
        <span
          key={b.stockIdx}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-card py-0.5 pr-2.5 pl-1 text-[12px] font-medium text-muted"
        >
          <StockMark ticker={b.quote?.ticker ?? "?"} size={16} />
          {b.weightBps / 100}% {b.quote?.ticker}
        </span>
      ))}
    </>
  );
}
