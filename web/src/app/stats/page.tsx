"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useReadContracts } from "wagmi";
import { koloCirclesAbi } from "@kolo/shared";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Notice, Panel, StockMark } from "@/components/ui";
import { AGENT_URL, agentFetch, basescanAddress, basescanTx, CONTRACTS, IS_LOCAL } from "@/lib/chain";
import { day, shortAddress, usd } from "@/lib/format";
import { useRecentPayouts, useStocks } from "@/hooks/useKolo";

type Stats = {
  wallets: number;
  circlesCreated: number;
  activeCircles: number;
  membersJoined: number;
  contributions: number;
  usdcContributed: string;
  roundsPaidOut: number;
  usdcSwapped: string;
  goalsCreated: number;
  autosavesSet: number;
  usdcSaved: string;
  updatedAt: number | null;
};

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Public traction page, computed from onchain events by the agent's indexer, plus the latest payouts read from Base. */
export default function StatsPage() {
  const { data, isError } = useQuery({
    queryKey: ["stats"],
    queryFn: () => agentFetch("/stats").then((r) => r.json() as Promise<Stats>),
    refetchInterval: 30_000,
    enabled: Boolean(AGENT_URL),
  });
  const unavailable = isError || !AGENT_URL;
  // While loading, tiles show a shimmer, never a number.
  const v = (f: (s: Stats) => ReactNode) => (data ? f(data) : undefined);

  return (
    <AppShell
      back="/"
      header={
        <PageHeader title="Kolo in numbers">
          <p className="mt-2 text-muted">Everything here is read from Kolo&apos;s contracts on Base.</p>
        </PageHeader>
      }
    >
      <div className="flex flex-col gap-6">
        {unavailable && !data ? (
          <Notice>Stats are unavailable right now.</Notice>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Tile big label="Payouts in stocks" value={v((s) => usd(BigInt(s.usdcSwapped)))} sub={v((s) => count(s.roundsPaidOut, "payout"))} />
              <Tile big label="Contributions" value={v((s) => usd(BigInt(s.usdcContributed)))} sub={v((s) => count(s.contributions, "contribution"))} />
              <Tile
                big
                label="Saved through goals"
                value={v((s) => usd(BigInt(s.usdcSaved)))}
                sub={v((s) => `${count(s.goalsCreated, "personal goal")}, ${s.autosavesSet.toLocaleString()} with autosave`)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Tile label="People saving" value={v((s) => s.wallets.toLocaleString())} />
              <Tile label="Circles created" value={v((s) => s.circlesCreated.toLocaleString())} />
              <Tile label="Circles running" value={v((s) => s.activeCircles.toLocaleString())} />
              <Tile label="Members joined" value={v((s) => s.membersJoined.toLocaleString())} />
            </div>
          </div>
        )}

        <RecentPayouts />

        <p className="text-[14px] text-muted">
          Contracts:{" "}
          <a className="font-semibold text-accent" href={basescanAddress(CONTRACTS.circles)} target="_blank" rel="noreferrer">
            circles
          </a>
          ,{" "}
          <a className="font-semibold text-accent" href={basescanAddress(CONTRACTS.vault)} target="_blank" rel="noreferrer">
            goals
          </a>
          .{data?.updatedAt ? ` Updated ${new Date(data.updatedAt * 1000).toUTCString()}.` : ""}
        </p>
      </div>
    </AppShell>
  );
}

function Tile({ label, value, sub, big }: { label: string; value?: ReactNode; sub?: ReactNode; big?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4 shadow-[var(--k-shadow)] sm:p-5">
      <p className="text-[13px] text-muted">{label}</p>
      {value !== undefined ? (
        <p className={`mt-1.5 font-semibold tabular ${big ? "text-[30px] leading-none tracking-[-0.05em] sm:text-[34px]" : "text-[26px] leading-none tracking-[-0.04em]"}`}>
          {value}
        </p>
      ) : (
        <span aria-hidden className={`mt-1.5 block animate-pulse rounded-lg bg-bg2 ${big ? "h-[34px] w-32" : "h-[26px] w-16"}`} />
      )}
      {big && (sub !== undefined ? <p className="mt-2 text-[13px] text-faint">{sub}</p> : <span aria-hidden className="mt-2 block h-4" />)}
    </div>
  );
}

/** The latest payouts across all circles, straight from the RoundPaid events on Base. */
function RecentPayouts() {
  const { data } = useRecentPayouts(8);
  const { quotes } = useStocks();
  const ids = [...new Set((data ?? []).map((p) => p.id))];
  const meta = useReadContracts({
    contracts: ids.flatMap((id) => [
      { address: CONTRACTS.circles, abi: koloCirclesAbi, functionName: "circleName" as const, args: [id] as const },
      { address: CONTRACTS.circles, abi: koloCirclesAbi, functionName: "getBasket" as const, args: [id] as const },
    ]),
    query: { enabled: ids.length > 0 },
  });
  const circleOf = (id: bigint) => {
    const i = ids.indexOf(id);
    const name = (meta.data?.[2 * i]?.result as string | undefined) || `Circle #${id}`;
    const basket = (meta.data?.[2 * i + 1]?.result as readonly [readonly number[], readonly number[]] | undefined)?.[0] ?? [];
    return { name, tickers: basket.map((s) => quotes[Number(s)]?.ticker ?? "") };
  };

  if (!data) return null;
  if (data.length === 0)
    return (
      <Panel>
        <p className="font-semibold">Recent payouts</p>
        <p className="mt-1 text-[14px] text-muted">No payouts yet.</p>
      </Panel>
    );

  const rows = data.map((p, i) => {
    const c = circleOf(p.id);
    const bought = c.tickers.map((t, j) => ({ t, amount: (Number(p.outs[j] ?? 0n) / 1e8).toFixed(4) }));
    // Newest first: an older payout for the same round further down means this one paid the rest of the pot.
    const rest = data.slice(i + 1).some((q) => q.id === p.id && q.round === p.round);
    return { ...p, circle: c.name, bought, roundLabel: `Round ${p.round + 1}${rest ? ", rest of the pot" : ""}` };
  });

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--k-shadow)]">
      <div className="flex items-center justify-between gap-3 border-b border-line2 px-5 py-3.5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Recent payouts</h2>
        <span className="hidden text-[13px] text-faint sm:inline">Bought within 1% of Coinbase&apos;s reference price</span>
      </div>

      {/* Tablet and desktop: a table. */}
      <table className="hidden w-full text-left text-[14px] md:table">
        <thead>
          <tr className="border-b border-line2 text-[12px] text-faint">
            <th scope="col" className="px-5 py-2.5 font-medium">Circle</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Received by</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Amount</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Bought</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Date</th>
            {!IS_LOCAL && <th scope="col" className="px-5 py-2.5"><span className="sr-only">Transaction</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line2">
          {rows.map((p) => (
            <tr key={p.tx + p.round} className="align-middle">
              <td className="px-5 py-3">
                <Link href={`/c/${p.id}`} className="font-semibold hover:underline">
                  {p.circle}
                </Link>
                <p className="text-[12px] text-faint">{p.roundLabel}</p>
              </td>
              <td className="px-3 py-3 font-mono text-[12px] text-muted">{shortAddress(p.recipient)}</td>
              <td className="px-3 py-3 text-right font-semibold tabular">{usd(p.usdcIn)}</td>
              <td className="px-3 py-3">
                <Bought items={p.bought} />
                {p.held && <p className="text-[12px] text-faint">Held until they catch up</p>}
              </td>
              <td className="px-3 py-3 whitespace-nowrap text-muted">{p.ts ? day(p.ts) : ""}</td>
              {!IS_LOCAL && (
                <td className="px-5 py-3 text-right">
                  <a href={basescanTx(p.tx)} target="_blank" rel="noreferrer" className="font-mono text-[12px] text-accent">
                    Basescan ↗
                  </a>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Phone: one row per payout. */}
      <ul className="divide-y divide-line2 md:hidden">
        {rows.map((p) => (
          <li key={p.tx + p.round} className="px-5 py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <Link href={`/c/${p.id}`} className="min-w-0 truncate font-semibold">
                {p.circle}
              </Link>
              <span className="shrink-0 font-semibold tabular">{usd(p.usdcIn)}</span>
            </div>
            <p className="mt-0.5 text-[13px] text-muted">
              {p.roundLabel} · <span className="font-mono text-[12px]">{shortAddress(p.recipient)}</span>
              {p.ts ? ` · ${day(p.ts)}` : ""}
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <Bought items={p.bought} />
              {!IS_LOCAL && (
                <a href={basescanTx(p.tx)} target="_blank" rel="noreferrer" className="shrink-0 font-mono text-[12px] text-accent">
                  Basescan ↗
                </a>
              )}
            </div>
            {p.held && <p className="text-[12px] text-faint">Held until they catch up</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Bought({ items }: { items: { t: string; amount: string }[] }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
      {items.map(({ t, amount }, i) => (
        <span key={`${t}-${i}`} className="inline-flex items-center gap-1.5">
          {t && <StockMark ticker={t} size={18} />}
          <span className="font-mono text-[12px] tabular">{amount}</span>
          <span className="text-muted">{t}</span>
        </span>
      ))}
    </span>
  );
}
