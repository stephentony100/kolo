"use client";

import { use } from "react";
import { AppShell } from "@/components/AppShell";
import { Panel, Row, StockMark } from "@/components/ui";
import { PriceStatus } from "@/components/PriceStatus";
import { useChainNow, useMyStocks, useStocks } from "@/hooks/useKolo";
import { useKoloAuth } from "@/lib/auth";
import { price8, shares, usd, valueUsdc } from "@/lib/format";
import { basescanAddress } from "@/lib/chain";

export default function StockPage({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = use(params);
  const { quotes } = useStocks();
  const now = useChainNow();
  const auth = useKoloAuth();
  const { items: mine } = useMyStocks(auth.address);
  const q = quotes.find((x) => x.ticker.toLowerCase() === ticker.toLowerCase());

  if (!q)
    return (
      <AppShell back="/">
        <p className="mt-10 text-center text-muted">Kolo doesn&apos;t support this stock.</p>
      </AppShell>
    );

  const raw = mine.find((m) => m.token === q.token)?.raw ?? 0n;
  const mult = q.multiplier ? Number(q.multiplier) / 1e18 : undefined;

  return (
    <AppShell back="/">
      <div className="mt-2 flex items-center gap-4">
        <StockMark ticker={q.ticker} size={56} />
        <div>
          <h1 className="text-[28px] font-extrabold">{q.name}</h1>
          <p className="text-muted">{q.ticker}, tokenized by Coinbase</p>
        </div>
      </div>

      <Panel className="mt-6">
        <p className="text-muted">Price per token</p>
        <p className="font-display text-[44px] font-extrabold leading-none tabular">{price8(q.price)}</p>
        <div className="mt-3">
          <PriceStatus quote={q} now={now} />
        </div>
      </Panel>

      {raw > 0n && q.price && (
        <Panel className="mt-4 divide-y divide-line">
          <Row label="You own" value={`${shares(raw, q.multiplier)} shares`} />
          <Row label="Worth about" value={usd(valueUsdc(raw, q.price))} />
        </Panel>
      )}

      <Panel className="mt-4 space-y-3 text-[15px]">
        <p>
          <b>How the price works.</b> This is Coinbase&apos;s reference price from Chainlink. It updates through the US
          trading week. On weekends and holidays it holds the last price, and Kolo waits for a fresh one before buying.
        </p>
        {mult !== undefined && (
          <p>
            <b>Dividends and splits.</b> Each token is currently worth {mult.toLocaleString("en-US", { maximumFractionDigits: 6 })}{" "}
            {mult === 1 ? "share" : "shares"}. Coinbase raises this number when dividends are reinvested, so your share
            count grows without you doing anything.
          </p>
        )}
        <p className="text-muted">
          Tokens don&apos;t carry voting rights. Stocks can go down as well as up. Only available outside the United
          States.
        </p>
        <a href={basescanAddress(q.token)} target="_blank" rel="noreferrer" className="block font-bold text-adire-600">
          Token contract on Basescan
        </a>
      </Panel>
    </AppShell>
  );
}
