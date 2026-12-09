"use client";

import type { Address } from "viem";
import { Chip, ListPanel } from "@/components/ui";
import { basescanTx, IS_LOCAL } from "@/lib/chain";
import { usd } from "@/lib/format";
import { usePayouts, useStocks, type CircleView } from "@/hooks/useKolo";
import { memberLabel } from "./shared";

/** Every payout so far: who received it, what it bought, and the transaction. */
export function Payouts({ circle, me }: { circle: CircleView; me?: Address }) {
  const { data } = usePayouts(circle.id);
  const { quotes } = useStocks();
  if (!data || data.length === 0) return null;
  return (
    <ListPanel title="Payouts" aside={<span className="hidden sm:inline">Bought within 1% of Coinbase&apos;s reference price</span>}>
      {data.map((p, i) => {
        const rest = data.slice(0, i).some((q) => q.round === p.round);
        const who = memberLabel(p.recipient, me);
        return (
          <div key={p.tx + p.round} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3.5 gap-y-1 px-5 py-3.5 md:grid-cols-[auto_minmax(0,1fr)_auto_auto] md:items-center">
            <Chip tone="paid" className="mt-0.5 md:mt-0">
              Round {p.round + 1}
            </Chip>
            <div className="min-w-0">
              <p className="font-semibold">
                {rest ? "Rest of the pot: " : ""}
                <span className={who === "You" ? "" : "font-mono text-[12px]"}>{who}</span> received{" "}
                <span className="tabular">{usd(p.usdcIn)}</span>
              </p>
              <p className="text-[13px] text-muted">
                {circle.basket
                  .map((b, j) => `${(Number(p.outs[j] ?? 0n) / 1e8).toFixed(4)} ${quotes[b.stockIdx]?.ticker}`)
                  .join(" + ")}
                {p.held ? `. Held until ${who === "You" ? "you catch" : "they catch"} up.` : ""}
              </p>
            </div>
            <span className="col-start-2 text-[12px] text-faint md:col-start-auto">Fair price ✓</span>
            {!IS_LOCAL ? (
              <a href={basescanTx(p.tx)} target="_blank" rel="noreferrer" className="col-start-2 font-mono text-[12px] text-accent md:col-start-auto">
                Basescan ↗
              </a>
            ) : (
              <span className="hidden md:block" />
            )}
          </div>
        );
      })}
    </ListPanel>
  );
}
