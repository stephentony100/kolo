"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { APP_NAME } from "@kolo/shared";
import { AppShell } from "@/components/AppShell";
import { Button, ButtonLink, Notice, Panel, StockMark } from "@/components/ui";
import { Reminders } from "@/components/Reminders";
import { useGoals, useMyGoalIds, type GoalView } from "@/hooks/useGoals";
import { goalTitle, targetProgress } from "@/lib/goals";
import { useKoloAuth } from "@/lib/auth";
import { isOnboarded, useClaimables, STATUS, useCircle, useMyCircleIds, useMyStocks, useStocks, useUsdcBalance, useChainNow } from "@/hooks/useKolo";
import { day, shares, usd, valueUsdc } from "@/lib/format";

export default function Page() {
  const auth = useKoloAuth();
  if (auth.status === "loading") return <AppShell><div className="h-40" /></AppShell>;
  return auth.status === "signed-in" ? <Home /> : <Welcome />;
}

function Welcome() {
  const auth = useKoloAuth();
  const router = useRouter();
  async function start(existing: boolean) {
    await (existing ? auth.useExistingWallet() : auth.createAccount());
    router.push(isOnboarded() ? "/" : "/onboarding");
  }
  return (
    <AppShell>
      <div className="adire -mx-4 mt-2 px-6 pb-10 pt-12 text-white">
        <h1 className="text-[42px] font-extrabold leading-[1.02]">
          Save with your people. Get paid in US stocks.
        </h1>
        <p className="mt-5 max-w-[34ch] text-[18px] text-white/85">
          {APP_NAME} is your ajo, on Base. Everyone puts in each week, and when it&apos;s your turn the pot arrives as
          shares of companies like Apple and NVIDIA.
        </p>
      </div>
      <ol className="mt-6 space-y-4">
        {[
          ["Start or join a circle", "Pick an amount, how often, and which stocks the pot buys."],
          ["Everyone contributes in USDC", "One tap each round. No gas fees, no seed phrase."],
          ["Take turns receiving the pot", "Paid out as tokenized stocks straight to your account."],
        ].map(([t, d], i) => (
          <li key={t} className="flex gap-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-adire-100 font-display font-bold text-adire-800">
              {i + 1}
            </span>
            <div>
              <p className="font-bold">{t}</p>
              <p className="text-muted">{d}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-8 space-y-3">
        <Button onClick={() => start(false)} busy={auth.pending}>
          Create account
        </Button>
        <div className="text-center">
          <Button variant="quiet" onClick={() => start(true)} disabled={auth.pending}>
            I already have a wallet
          </Button>
        </div>
        {auth.error && <Notice tone="error">{auth.error.message.split("\n")[0]}</Notice>}
      </div>
      <p className="mt-8 text-[14px] text-muted">
        Uses Face ID or your fingerprint. Tokenized stocks are issued by Coinbase and are only available outside the
        United States. Stocks can go down as well as up.
      </p>
    </AppShell>
  );
}

function Home() {
  const auth = useKoloAuth();
  const router = useRouter();
  const { data: usdc } = useUsdcBalance(auth.address);
  const { quotes, isLoading: pricesLoading } = useStocks();
  const { items: held, loaded } = useMyStocks(auth.address);
  const { data: circleIds } = useMyCircleIds(auth.address);
  const { data: goalIds } = useMyGoalIds(auth.address);
  const claims = useClaimables(auth.address);
  const { goals, loaded: goalsLoaded } = useGoals(goalIds ?? []);
  const openGoals = goals.filter((g) => !g.closed);

  useEffect(() => {
    if (!isOnboarded()) router.replace("/onboarding");
  }, [router]);

  const positions = held
    .map((h) => {
      const q = quotes.find((x) => x.token === h.token)!;
      return { ...q, raw: h.raw, value: q.price ? valueUsdc(h.raw, q.price) : 0n };
    })
    .filter((p) => p.raw > 0n)
    .sort((a, b) => Number(b.value - a.value));
  // Stocks in the person's own account plus stocks held for them in their goals.
  const goalValue = openGoals.reduce(
    (s, g) => s + g.basket.reduce((v, b, i) => v + (quotes[b.stockIdx]?.price ? valueUsdc(g.balances[i] ?? 0n, quotes[b.stockIdx].price!) : 0n), 0n),
    0n,
  );
  const stockValue = positions.reduce((s, p) => s + p.value, 0n) + goalValue;

  return (
    <AppShell>
      <Panel className="mt-2">
        <p className="text-muted">Saved in stocks</p>
        <p className="mt-1 font-display text-[44px] font-extrabold leading-none tabular" aria-busy={!loaded || !goalsLoaded || pricesLoading}>
          {loaded && goalsLoaded && !pricesLoading ? usd(stockValue) : <span className="inline-block h-11 w-40 animate-pulse rounded-xl bg-adire-50 align-middle" />}
        </p>
        <p className="mt-3 text-[15px] text-muted">
          Plus <span className="font-bold text-ink tabular">{usd(usdc)}</span> USDC ready to save.{" "}
          <Link href="/deposit" className="font-bold text-adire-600">
            Add money
          </Link>
        </p>
      </Panel>

      {claims.length > 0 && (
        <div className="mt-4">
          <Notice tone="ok">
            A circle payout is waiting for you to collect.{" "}
            <Link href="/account" className="font-bold underline">
              Collect it
            </Link>
          </Notice>
        </div>
      )}

      <h2 className="mt-8 mb-3 text-xl font-bold">Your circles</h2>
      {circleIds && circleIds.length > 0 ? (
        <ul className="space-y-3">
          {circleIds.map((id) => (
            <li key={id.toString()}>
              <CircleCard id={id} />
            </li>
          ))}
        </ul>
      ) : (
        <Panel>
          <p className="font-bold">You&apos;re not in a circle yet</p>
          <p className="mt-1 text-muted">Start one and share the link in your WhatsApp group, or open an invite link.</p>
          <div className="mt-4">
            <ButtonLink href="/circles/new">Start a circle</ButtonLink>
          </div>
        </Panel>
      )}

      <h2 className="mt-8 mb-3 text-xl font-bold">Your goals</h2>
      {openGoals.length > 0 ? (
        <ul className="space-y-3">
          {openGoals.map((g) => (
            <li key={g.id.toString()}>
              <GoalCard goal={g} />
            </li>
          ))}
          <li>
            <Link href="/goals/new" className="block py-1 text-center font-bold text-adire-600">
              Start another goal
            </Link>
          </li>
        </ul>
      ) : (
        <Panel>
          <p className="font-bold">Save on your own too</p>
          <p className="mt-1 text-muted">Aim for a share of NVDA, autosave a few dollars a week, or lock savings away.</p>
          <div className="mt-4">
            <ButtonLink href="/goals/new" variant="secondary">
              Start a goal
            </ButtonLink>
          </div>
        </Panel>
      )}

      {((circleIds && circleIds.length > 0) || openGoals.some((g) => g.autosave.active)) && <Reminders address={auth.address} />}

      {positions.length > 0 && (
        <>
          <h2 className="mt-8 mb-3 text-xl font-bold">Your stocks</h2>
          <Panel className="divide-y divide-line p-0">
            {positions.map((p) => (
              <Link key={p.token} href={`/stocks/${p.ticker}`} className="flex items-center gap-3 px-5 py-4">
                <StockMark ticker={p.ticker} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{p.ticker}</p>
                  <p className="text-[14px] text-muted">{shares(p.raw, p.multiplier)} shares</p>
                </div>
                <p className="font-bold tabular">{usd(p.value)}</p>
              </Link>
            ))}
          </Panel>
          <p className="mt-3 text-[13px] text-muted">
            Valued at the latest Coinbase reference price. Tokenized stocks issued by Coinbase; they don&apos;t carry
            voting rights. Dividends are reinvested automatically.
          </p>
        </>
      )}
      <p className="mt-10 text-center text-[14px]">
        <Link href="/stats" className="text-muted underline underline-offset-4">
          Kolo in numbers
        </Link>
      </p>
    </AppShell>
  );
}

function CircleCard({ id }: { id: bigint }) {
  const { circle } = useCircle(id);
  const now = useChainNow();
  if (!circle) return <Panel className="h-24 animate-pulse">{null}</Panel>;
  const status =
    circle.status === STATUS.OPEN
      ? `Waiting to start, ${circle.memberCount} of ${circle.maxMembers} joined`
      : circle.status === STATUS.ACTIVE
        ? circle.nextRound < circle.rounds
          ? `Round ${circle.nextRound + 1} of ${circle.rounds}, due ${day(circle.firstDeadline + circle.nextRound * circle.period)}`
          : "All rounds paid out"
        : circle.status === STATUS.CLOSED
          ? "Finished"
          : circle.status === STATUS.ABANDONED
            ? "Ended early, paid out in USDC"
            : "Cancelled";
  const dueSoon =
    circle.status === STATUS.ACTIVE &&
    circle.firstDeadline + circle.nextRound * circle.period - now < 2 * 86400 &&
    circle.nextRound < circle.rounds;
  return (
    <Link href={`/c/${id}`} className="block rounded-3xl bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold">{circle.name}</p>
          <p className="text-[15px] text-muted">{status}</p>
        </div>
        <p className="font-display text-xl font-bold tabular">{usd(circle.contribution, { cents: false })}</p>
      </div>
      {dueSoon && <p className="mt-3 text-[14px] font-bold text-[#6b4a0c]">Contribution due soon</p>}
    </Link>
  );
}

function GoalCard({ goal }: { goal: GoalView }) {
  const { quotes } = useStocks();
  const now = useChainNow();
  const tickers = goal.basket.map((b) => quotes[b.stockIdx]?.ticker ?? "");
  const value = goal.basket.reduce(
    (v, b, i) => v + (quotes[b.stockIdx]?.price ? valueUsdc(goal.balances[i] ?? 0n, quotes[b.stockIdx].price!) : 0n),
    0n,
  );
  const p = goal.targetShares > 0n ? targetProgress(goal.sharesUI[0] ?? 0n, goal.targetShares) : undefined;
  const sub = [
    goal.autosave.amount > 0n ? (goal.autosave.active ? `Autosave ${usd(goal.autosave.amount)}` : "Autosave paused") : null,
    goal.unlockTime > now ? "Locked" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Link href={`/g/${goal.id}`} className="block rounded-3xl bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold">{goalTitle(tickers, goal.targetShares)}</p>
          {sub && <p className="text-[15px] text-muted">{sub}</p>}
        </div>
        <p className="font-display text-xl font-bold tabular">{usd(value)}</p>
      </div>
      {p !== undefined && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-adire-50" aria-hidden>
          <div className="h-full rounded-full bg-adire-800" style={{ width: `${p * 100}%` }} />
        </div>
      )}
    </Link>
  );
}
