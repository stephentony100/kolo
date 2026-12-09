"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useReadContracts } from "wagmi";
import { encodeFunctionData, erc20Abi, type Address } from "viem";
import { koloCirclesAbi } from "@kolo/shared";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button, ButtonLink, Notice, Panel, Row, StockMark } from "@/components/ui";
import { Reminders } from "@/components/Reminders";
import { ThemeSwitch } from "@/components/shell/ThemeSwitch";
import { useKoloAuth } from "@/lib/auth";
import { CONTRACTS, IS_LOCAL, basescanAddress } from "@/lib/chain";
import { approveExact } from "@/lib/calls";
import { shares, shortAddress, usd } from "@/lib/format";
import { useClaimables, useStocks, useUsdcBalance } from "@/hooks/useKolo";
import { useGoals, useMyGoalIds, useVaultAllowance } from "@/hooks/useGoals";
import { useKoloAction } from "@/hooks/useKoloAction";

/**
 * One settings row: title and a line of context on the left (desktop), the controls on the right. On a phone the
 * title sits above the card. A section whose body renders nothing (no payouts to collect, no approvals, reminders
 * already on) hides itself.
 */
function Section({ title, hint, children }: { title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-line py-6 first:border-t-0 first:pt-0 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10 xl:grid-cols-[260px_minmax(0,1fr)] has-[.k-body:empty]:hidden">
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
        {hint && <p className="mt-1 text-[14px] text-muted md:text-[13px]">{hint}</p>}
      </div>
      <div className="k-body min-w-0 [&>*]:mt-0">{children}</div>
    </section>
  );
}

export default function AccountPage() {
  const auth = useKoloAuth();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const { data: usdc } = useUsdcBalance(auth.address);

  if (auth.status === "signed-out")
    return (
      <AppShell back="/">
        <Panel className="mt-10 text-center md:mx-auto md:max-w-md">
          <p className="font-semibold">You&apos;re signed out.</p>
          <div className="mt-5">
            <ButtonLink href="/">Sign in</ButtonLink>
          </div>
        </Panel>
      </AppShell>
    );
  if (!auth.address)
    return (
      <AppShell back="/">
        <div className="mt-4 space-y-4 md:mt-0 md:max-w-[980px]">
          <div className="h-16 w-full max-w-md animate-pulse rounded-2xl bg-card" />
          <div className="h-48 animate-pulse rounded-2xl bg-card" />
        </div>
      </AppShell>
    );

  return (
    <AppShell back="/" header={<PageHeader eyebrow="Account" title="Your account" />}>
      <div className="md:max-w-[980px]">
        <Section title="Your Kolo address" hint="Your own account on Base. Send USDC here to start saving.">
          <Panel>
            <p className="break-all font-mono text-[14px] leading-relaxed">{auth.address}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
              <Button
                variant="secondary"
                size="md"
                className="sm:min-w-24"
                onClick={async () => {
                  await navigator.clipboard.writeText(auth.address!);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
              <ButtonLink href="/deposit" variant="secondary" size="md">
                Add USDC
              </ButtonLink>
            </div>
            <div className="mt-3 divide-y divide-line2 border-t border-line2">
              <Row label="USDC" value={usd(usdc)} />
              {!IS_LOCAL && (
                <Row
                  label="Onchain"
                  value={
                    <a href={basescanAddress(auth.address)} target="_blank" rel="noreferrer" className="text-accent">
                      View on Basescan ↗
                    </a>
                  }
                />
              )}
            </div>
          </Panel>
        </Section>

        <Section title="Appearance" hint="Light, dark, or follow your device.">
          <Panel>
            <ThemeSwitch className="max-w-[320px] [&>button]:py-2" />
          </Panel>
        </Section>

        <Section title="Waiting for you to collect" hint="A circle couldn't send these to you automatically. Collect them now.">
          <Claims address={auth.address} />
        </Section>

        <Section title="Reminders">
          <Reminders address={auth.address} />
        </Section>

        <Section title="USDC you've allowed Kolo to use" hint="Kolo never asks for unlimited approval.">
          <Approvals address={auth.address} />
        </Section>

        <Section title="Sign out" hint="Signing out doesn't touch your money. Sign back in with the same passkey to see it again.">
          <Panel className="flex items-center justify-between gap-4">
            <p className="font-mono text-[13px] text-muted">{shortAddress(auth.address)}</p>
            <Button
              variant="secondary"
              size="md"
              onClick={async () => {
                await auth.signOut();
                router.push("/");
              }}
            >
              Sign out
            </Button>
          </Panel>
        </Section>
      </div>
    </AppShell>
  );
}

/**
 * Payouts the circles contract couldn't push to this address (for example while a token transfer to it was
 * blocked) wait here until claimed.
 */
function Claims({ address }: { address: Address }) {
  const action = useKoloAction();
  const { quotes } = useStocks();
  const items = useClaimables(address);
  if (items.length === 0) return null;
  return (
    <section className="overflow-hidden rounded-2xl border border-gold-line bg-gold-50">
      <ul className="divide-y divide-gold-line">
        {items.map((x) => {
          const stock = quotes.find((s) => s.token.toLowerCase() === x.token.toLowerCase());
          return (
            <li key={x.token} className="flex items-center justify-between gap-3 px-5 py-3.5">
              <span className="flex min-w-0 items-center gap-3">
                {stock && <StockMark ticker={stock.ticker} size={30} />}
                <span className="font-semibold tabular text-gold-ink">
                  {stock ? `${shares(x.amount, stock.multiplier)} ${stock.ticker}` : `${usd(x.amount)} USDC`}
                </span>
              </span>
              <Button
                size="md"
                className="min-w-24"
                busy={action.busy}
                onClick={() =>
                  action.run([
                    { to: CONTRACTS.circles, data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "claim", args: [x.token] }) },
                  ])
                }
              >
                Collect
              </Button>
            </li>
          );
        })}
      </ul>
      {action.error && (
        <div className="px-5 pb-4">
          <Notice tone="error">{action.error}</Notice>
        </div>
      )}
    </section>
  );
}

/** Leftover USDC approvals. Kolo approvals are always bounded; this lets people zero them out. */
function Approvals({ address }: { address: Address }) {
  const action = useKoloAction();
  const { data: vaultAllowance } = useVaultAllowance(address);
  const { data: goalIds } = useMyGoalIds(address);
  const { goals } = useGoals(goalIds ?? []);
  const circlesAllowance = useReadContracts({
    contracts: [{ address: CONTRACTS.usdc, abi: erc20Abi, functionName: "allowance", args: [address, CONTRACTS.circles] }],
    query: { refetchInterval: 15_000 },
  }).data?.[0]?.result as bigint | undefined;
  const autosaving = goals.some((g) => !g.closed && g.autosave.active);
  const rows = [
    { label: "Goals", spender: CONTRACTS.vault, amount: vaultAllowance ?? 0n, inUse: autosaving },
    { label: "Circles", spender: CONTRACTS.circles, amount: circlesAllowance ?? 0n, inUse: false },
  ].filter((r) => r.amount > 0n);
  if (rows.length === 0) return null;
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--k-shadow)]">
      <ul className="divide-y divide-line2">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <span className="min-w-0">
              <span className="font-semibold">
                {r.label}: <span className="tabular">{usd(r.amount)}</span>
              </span>
              <span className="block text-[14px] text-muted">
                {r.inUse ? "Used by your autosave. Turn autosave off first to remove it." : "Not needed right now."}
              </span>
            </span>
            {!r.inUse && (
              <Button
                variant="secondary"
                size="md"
                className="min-w-24 shrink-0"
                busy={action.busy}
                onClick={() => action.run([approveExact(CONTRACTS.usdc, r.spender, 0n)])}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {action.error && (
        <div className="px-5 pb-4">
          <Notice tone="error">{action.error}</Notice>
        </div>
      )}
    </section>
  );
}
