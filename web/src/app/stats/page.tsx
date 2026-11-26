"use client";

import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Panel } from "@/components/ui";
import { AGENT_URL, basescanAddress, CONTRACTS } from "@/lib/chain";
import { usd } from "@/lib/format";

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

/** Public traction page, computed from onchain events by the agent's indexer. */
export default function StatsPage() {
  const { data, isError } = useQuery({
    queryKey: ["stats"],
    queryFn: () => fetch(`${AGENT_URL}/stats`).then((r) => r.json() as Promise<Stats>),
    refetchInterval: 30_000,
    enabled: Boolean(AGENT_URL),
  });

  const rows: [string, string][] = data
    ? [
        ["People saving", data.wallets.toLocaleString()],
        ["Circles started", `${data.circlesCreated} (${data.activeCircles} running)`],
        ["Members joined", data.membersJoined.toLocaleString()],
        ["Contributions", `${data.contributions} (${usd(BigInt(data.usdcContributed))})`],
        ["Payouts in stocks", `${data.roundsPaidOut} (${usd(BigInt(data.usdcSwapped))})`],
        ["Personal goals", `${data.goalsCreated}, ${data.autosavesSet} with autosave`],
        ["Saved through goals", usd(BigInt(data.usdcSaved))],
      ]
    : [];

  return (
    <AppShell back="/">
      <h1 className="mt-2 text-[32px] font-extrabold">Kolo in numbers</h1>
      <p className="mt-2 text-muted">Everything here is read from Kolo&apos;s contracts on Base.</p>
      <Panel className="mt-5 divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 py-3">
            <span className="text-muted">{k}</span>
            <span className="font-display text-xl font-bold tabular">{v}</span>
          </div>
        ))}
        {!data && <p className="py-3 text-muted">{isError || !AGENT_URL ? "Stats are unavailable right now." : "Loading"}</p>}
      </Panel>
      <p className="mt-4 text-[14px] text-muted">
        Contracts:{" "}
        <a className="font-bold text-adire-600" href={basescanAddress(CONTRACTS.circles)} target="_blank" rel="noreferrer">
          circles
        </a>
        ,{" "}
        <a className="font-bold text-adire-600" href={basescanAddress(CONTRACTS.vault)} target="_blank" rel="noreferrer">
          goals
        </a>
        .{data?.updatedAt ? ` Updated ${new Date(data.updatedAt * 1000).toUTCString()}.` : ""}
      </p>
    </AppShell>
  );
}
