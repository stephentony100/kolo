"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useReadContracts } from "wagmi";
import { encodeFunctionData, erc20Abi, type Address } from "viem";
import { koloCirclesAbi } from "@kolo/shared";
import { AppShell } from "@/components/AppShell";
import { Button, ButtonLink, Notice, Panel, Row } from "@/components/ui";
import { Reminders } from "@/components/Reminders";
import { useKoloAuth } from "@/lib/auth";
import { CONTRACTS, IS_LOCAL, basescanAddress } from "@/lib/chain";
import { approveExact } from "@/lib/calls";
import { shares, usd } from "@/lib/format";
import { useClaimables, useStocks, useUsdcBalance } from "@/hooks/useKolo";
import { useGoals, useMyGoalIds, useVaultAllowance } from "@/hooks/useGoals";
import { useKoloAction } from "@/hooks/useKoloAction";

export default function AccountPage() {
  const auth = useKoloAuth();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const { data: usdc } = useUsdcBalance(auth.address);

  if (auth.status === "signed-out")
    return (
      <AppShell back="/">
        <p className="mt-10 text-center text-muted">You&apos;re signed out.</p>
        <div className="mt-6">
          <ButtonLink href="/">Sign in</ButtonLink>
        </div>
      </AppShell>
    );
  if (!auth.address) return <AppShell back="/"><div className="mt-10 h-40 animate-pulse rounded-3xl bg-white" /></AppShell>;

  return (
    <AppShell back="/">
      <h1 className="mt-2 text-[32px] font-extrabold">Your account</h1>

      <Panel className="mt-5">
        <p className="text-muted">Your Kolo address on Base</p>
        <p className="mt-1 break-all font-bold tabular">{auth.address}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            className="!py-3"
            onClick={async () => {
              await navigator.clipboard.writeText(auth.address!);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
          <ButtonLink href="/deposit" variant="secondary">
            Add USDC
          </ButtonLink>
        </div>
        <div className="mt-3 divide-y divide-line">
          <Row label="USDC" value={usd(usdc)} />
          {!IS_LOCAL && (
            <Row
              label="Onchain"
              value={
                <a href={basescanAddress(auth.address)} target="_blank" rel="noreferrer" className="text-adire-600">
                  View on Basescan
                </a>
              }
            />
          )}
        </div>
      </Panel>

      <Claims address={auth.address} />
      <Reminders address={auth.address} />
      <Approvals address={auth.address} />

      <div className="mt-8 text-center">
        <Button
          variant="quiet"
          onClick={async () => {
            await auth.signOut();
            router.push("/");
          }}
        >
          Sign out
        </Button>
      </div>
      <p className="mt-2 text-center text-[13px] text-muted">
        Signing out doesn&apos;t touch your money. Sign back in with the same passkey to see it again.
      </p>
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
    <Panel className="mt-4">
      <p className="font-bold">Waiting for you to collect</p>
      <p className="mt-1 text-[15px] text-muted">A circle couldn&apos;t send these to you automatically. Collect them now.</p>
      <ul className="mt-3 divide-y divide-line">
        {items.map((x) => {
          const stock = quotes.find((s) => s.token.toLowerCase() === x.token.toLowerCase());
          return (
            <li key={x.token} className="flex items-center justify-between gap-3 py-3">
              <span className="font-bold">
                {stock ? `${shares(x.amount, stock.multiplier)} ${stock.ticker}` : `${usd(x.amount)} USDC`}
              </span>
              <Button
                className="!w-28 !px-3 !py-2.5"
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
      {action.error && <div className="mt-2"><Notice tone="error">{action.error}</Notice></div>}
    </Panel>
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
    <Panel className="mt-4">
      <p className="font-bold">USDC you&apos;ve allowed Kolo to use</p>
      <ul className="mt-3 divide-y divide-line">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-3 py-3">
            <span>
              <span className="font-bold">
                {r.label}: {usd(r.amount)}
              </span>
              <span className="block text-[14px] text-muted">
                {r.inUse ? "Used by your autosave. Turn autosave off first to remove it." : "Not needed right now."}
              </span>
            </span>
            {!r.inUse && (
              <Button
                variant="secondary"
                className="!w-28 !px-3 !py-2.5"
                busy={action.busy}
                onClick={() => action.run([approveExact(CONTRACTS.usdc, r.spender, 0n)])}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {action.error && <div className="mt-2"><Notice tone="error">{action.error}</Notice></div>}
      <p className="mt-2 text-[13px] text-muted">Kolo never asks for unlimited approval.</p>
    </Panel>
  );
}
