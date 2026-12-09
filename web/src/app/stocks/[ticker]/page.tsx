"use client";

import { use } from "react";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Eyebrow, Panel, Row, StockMark } from "@/components/ui";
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
        <Panel className="mt-10 text-center md:mx-auto md:max-w-md">
          <p className="font-semibold">Kolo doesn&apos;t support this stock.</p>
        </Panel>
      </AppShell>
    );

  const raw = mine.find((m) => m.token === q.token)?.raw ?? 0n;
  const mult = q.multiplier ? Number(q.multiplier) / 1e18 : undefined;

  const holding =
    raw > 0n && q.price ? (
      <Panel>
        <Eyebrow>In your account</Eyebrow>
        <div className="mt-2 divide-y divide-line2">
          <Row label="You own" value={`${shares(raw, q.multiplier)} shares`} />
          <Row label="Worth about" value={usd(valueUsdc(raw, q.price))} />
        </div>
      </Panel>
    ) : undefined;

  return (
    <AppShell
      back="/"
      header={
        <div className="flex items-center gap-4">
          <StockMark ticker={q.ticker} size={56} />
          <PageHeader title={q.name}>
            <p className="mt-1 text-muted">{q.ticker}, tokenized by Coinbase</p>
          </PageHeader>
        </div>
      }
      rail={
        <>
          {holding}
          <Panel className="space-y-3 text-[14px]">
            <p className="text-muted">
              Tokens don&apos;t carry voting rights. Stocks can go down as well as up. Only available outside the United
              States.
            </p>
            <a href={basescanAddress(q.token)} target="_blank" rel="noreferrer" className="block font-semibold text-accent">
              Token contract on Basescan ↗
            </a>
          </Panel>
        </>
      }
    >
      <Panel>
        <Eyebrow>Price per token</Eyebrow>
        <p className="mt-2 text-[44px] leading-none font-semibold tracking-[-0.055em] tabular sm:text-[52px]">{price8(q.price)}</p>
        <div className="mt-4">
          <PriceStatus quote={q} now={now} />
        </div>
      </Panel>

      <div className={`grid gap-4 ${mult !== undefined ? "md:grid-cols-2" : ""}`}>
        <Panel className="text-[15px]">
          <h2 className="font-semibold">How the price works</h2>
          <p className="mt-1.5 text-muted">
            This is Coinbase&apos;s reference price from Chainlink. It updates through the US trading week. On weekends and
            holidays it holds the last price, and Kolo waits for a fresh one before buying.
          </p>
        </Panel>
        {mult !== undefined && (
          <Panel className="text-[15px]">
            <h2 className="font-semibold">Dividends and splits</h2>
            <p className="mt-1.5 text-muted">
              Each token is currently worth{" "}
              <span className="font-semibold text-ink tabular">{mult.toLocaleString("en-US", { maximumFractionDigits: 6 })}</span>{" "}
              {mult === 1 ? "share" : "shares"}. Coinbase raises this number when dividends are reinvested, so your share
              count grows without you doing anything.
            </p>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
