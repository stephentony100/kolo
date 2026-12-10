"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Address } from "viem";
import { AppShell, PageHeader } from "@/components/AppShell";
import { SkyCard } from "@/components/SkyCard";
import { ButtonLink, Chip, Eyebrow, ListPanel, Notice, Panel, StockMark } from "@/components/ui";
import { Reminders } from "@/components/Reminders";
import { Landing } from "@/components/landing/Landing";
import { useGoals, useMyGoalIds, type GoalView } from "@/hooks/useGoals";
import { goalTitle, targetProgress } from "@/lib/goals";
import { useKoloAuth } from "@/lib/auth";
import {
  isOnboarded,
  useClaimables,
  STATUS,
  useCircle,
  useCircleDetail,
  useMyCircleIds,
  useMyStocks,
  useStocks,
  useUsdcBalance,
  useChainNow,
  type CircleView,
} from "@/hooks/useKolo";
import { openRound, roundDeadline, unpaidRounds } from "@/lib/circles";
import { day, shares, usd, valueUsdc } from "@/lib/format";
import { GAS_SPONSORED } from "@/lib/chain";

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
    <Landing
      onStart={() => start(false)}
      onExistingWallet={() => start(true)}
      pending={auth.pending}
      error={auth.error ? auth.error.message.split("\n")[0] : null}
    />
  );
}

function Home() {
  const auth = useKoloAuth();
  const router = useRouter();
  const now = useChainNow();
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
  // Headline is everything the person has in Kolo: stocks plus USDC waiting to be saved.
  const balanceLoaded = loaded && goalsLoaded && !pricesLoading && usdc !== undefined;
  const hasCircles = Boolean(circleIds && circleIds.length > 0);
  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date(now * 1000));

  const next = (
    <>
      {(circleIds ?? []).map((id) => (
        <CircleNext key={id.toString()} id={id} me={auth.address} />
      ))}
      {circleIds?.length === 0 && (
        <Panel>
          <Eyebrow>Up next</Eyebrow>
          <p className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em]">Start your first circle</p>
          <p className="mt-1 text-[14px] text-muted">Share the link in your WhatsApp group. Friends join in two taps.</p>
          <ButtonLink href="/circles/new" className="mt-4">
            Start a circle
          </ButtonLink>
        </Panel>
      )}
    </>
  );

  const rail = (
    <>
      {positions.length > 0 && (
        <ListPanel title="Your stocks" aside="Coinbase reference price">
          {positions.map((p) => (
            <Link key={p.token} href={`/stocks/${p.ticker}`} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-bg2">
              <StockMark ticker={p.ticker} size={30} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.ticker}</p>
                <p className="font-mono text-[11px] text-faint">{shares(p.raw, p.multiplier)} sh</p>
              </div>
              <p className="font-semibold tabular">{usd(p.value)}</p>
            </Link>
          ))}
          {goalValue > 0n && <p className="px-5 py-3 text-[12px] text-faint">Plus {usd(goalValue)} held in your goals.</p>}
        </ListPanel>
      )}
      {(hasCircles || openGoals.some((g) => g.autosave.active)) && <Reminders address={auth.address} />}
    </>
  );

  return (
    <AppShell
      next={next}
      rail={rail}
      header={
        <PageHeader
          eyebrow={today}
          title="Home"
          actions={
            <div className="hidden gap-2 md:flex">
              <ButtonLink href="/goals/new" variant="secondary" size="md">
                New goal
              </ButtonLink>
              <ButtonLink href="/circles/new" size="md">
                New circle
              </ButtonLink>
            </div>
          }
        />
      }
    >
      <SkyCard className="min-h-[196px]">
        <div className="px-6 pt-5 pb-8">
          <div className="flex items-start justify-between gap-3">
            <p className="text-white/80">Your balance</p>
            <Link
              href="/deposit"
              className="rounded-[9px] border border-white/20 bg-white/15 px-3 py-1.5 text-[13px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25"
            >
              + Add money
            </Link>
          </div>
          <p className="mt-1.5 text-[46px] leading-none font-semibold tracking-[-0.055em] tabular sm:text-[52px]" aria-busy={!balanceLoaded}>
            {balanceLoaded ? usd(stockValue + usdc!) : <span className="inline-block h-11 w-40 animate-pulse rounded-xl bg-white/20 align-middle" />}
          </p>
          <p className="mt-3 text-[15px] text-white/85">
            <span className="font-semibold text-white tabular">{balanceLoaded ? usd(stockValue) : "—"}</span> in stocks ·{" "}
            <span className="font-semibold text-white tabular">{usd(usdc)}</span> USDC ready to save
          </p>
        </div>
      </SkyCard>

      {claims.length > 0 && (
        <Notice tone="arrived">
          A circle payout is waiting for you to collect.{" "}
          <Link href="/account" className="font-semibold underline">
            Collect it
          </Link>
        </Notice>
      )}

      {hasCircles ? (
        <ListPanel title="Your circles" aside={`${circleIds!.length} ${circleIds!.length === 1 ? "circle" : "circles"}`}>
          {circleIds!.map((id) => (
            <CircleRow key={id.toString()} id={id} />
          ))}
        </ListPanel>
      ) : (
        circleIds && (
          <Panel>
            <p className="font-semibold">You&apos;re not in a circle yet</p>
            <p className="mt-1 text-muted">Start one and share the link in your WhatsApp group, or open an invite link.</p>
            <div className="mt-4 md:max-w-[240px]">
              <ButtonLink href="/circles/new">Start a circle</ButtonLink>
            </div>
          </Panel>
        )
      )}

      <section>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Your goals</h2>
          <span className="hidden text-[13px] text-faint sm:inline">Between payouts, save on your own</span>
        </div>
        {openGoals.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {openGoals.map((g) => (
              <GoalCard key={g.id.toString()} goal={g} />
            ))}
            <Link
              href="/goals/new"
              className="grid min-h-[120px] place-items-center rounded-2xl border border-dashed border-line text-[14px] font-semibold text-accent transition-colors hover:bg-card"
            >
              + Start another goal
            </Link>
          </div>
        ) : (
          <Panel>
            <p className="font-semibold">Save on your own too</p>
            <p className="mt-1 text-muted">Aim for a share of NVDA, autosave a few dollars a week, or lock savings away.</p>
            <div className="mt-4 md:max-w-[240px]">
              <ButtonLink href="/goals/new" variant="secondary">
                Start a goal
              </ButtonLink>
            </div>
          </Panel>
        )}
      </section>

      {positions.length > 0 && (
        <p className="text-[12px] text-faint">
          Valued at the latest Coinbase reference price. Tokenized stocks issued by Coinbase; they don&apos;t carry voting
          rights. Dividends are reinvested automatically.
        </p>
      )}
      <p className="text-center text-[14px] md:hidden">
        <Link href="/stats" className="text-muted underline underline-offset-4">
          Kolo in numbers
        </Link>
      </p>
    </AppShell>
  );
}

function circleStatus(circle: CircleView): string {
  if (circle.status === STATUS.OPEN) return "Waiting to start";
  if (circle.status === STATUS.ACTIVE)
    return circle.nextRound < circle.rounds ? `Round ${circle.nextRound + 1} of ${circle.rounds}` : "All rounds paid out";
  if (circle.status === STATUS.CLOSED) return "Finished";
  if (circle.status === STATUS.ABANDONED) return "Ended early, paid out in USDC";
  return "Cancelled";
}

function every(period: number): string {
  const days = Math.round(period / 86400);
  return days === 7 ? "weekly" : days % 7 === 0 ? `every ${days / 7} weeks` : `every ${days} days`;
}

function CircleRow({ id }: { id: bigint }) {
  const { circle } = useCircle(id);
  const { quotes } = useStocks();
  const now = useChainNow();
  if (!circle) return <div className="h-[68px] animate-pulse bg-bg2/60" />;
  const tickers = circle.basket.map((b) => quotes[b.stockIdx]?.ticker).filter(Boolean).join(" + ");
  const live = circle.status === STATUS.ACTIVE && circle.nextRound < circle.rounds;
  const deadline = roundDeadline(circle, circle.nextRound);
  const dueSoon = live && deadline - now < 2 * 86400;
  const segments = circle.status === STATUS.OPEN ? circle.maxMembers : circle.rounds;
  return (
    <Link
      href={`/c/${id}`}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-3.5 transition-colors hover:bg-bg2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_72px]"
    >
      <div className="min-w-0">
        <p className="truncate font-semibold">{circle.name}</p>
        <p className="truncate text-[13px] text-muted">
          {usd(circle.contribution, { cents: false })} {every(circle.period)}
          {tickers && ` · ${tickers}`}
        </p>
      </div>
      <p className="text-right font-semibold tabular sm:order-last">{usd(circle.contribution)}</p>
      <div className="col-span-2 sm:col-span-1">
        <div className="flex gap-[3px]" aria-hidden>
          {Array.from({ length: segments }, (_, i) => (
            <i
              key={i}
              className={`h-1.5 flex-1 rounded-full ${
                circle.status === STATUS.OPEN
                  ? i < circle.memberCount
                    ? "bg-accent"
                    : "bg-line"
                  : i < circle.nextRound
                    ? "bg-paid"
                    : i === circle.nextRound && live
                      ? "bg-gold"
                      : "bg-line"
              }`}
            />
          ))}
        </div>
        <p className="mt-1.5 text-[12px] text-faint">{circleStatus(circle)}</p>
      </div>
      <div className="hidden sm:block">
        {circle.status === STATUS.OPEN ? (
          <Chip>
            {circle.memberCount} of {circle.maxMembers} joined
          </Chip>
        ) : live ? (
          <Chip tone={dueSoon ? "gold" : "neutral"}>Due {day(deadline)}</Chip>
        ) : null}
      </div>
    </Link>
  );
}

/** Rail card for one circle: a payment that's due (gold), else when your turn comes. */
function CircleNext({ id, me }: { id: bigint; me?: Address }) {
  const { circle } = useCircle(id);
  const detail = useCircleDetail(circle);
  const now = useChainNow();
  if (!circle || !me || circle.status !== STATUS.ACTIVE || circle.nextRound >= circle.rounds) return null;
  const self = circle.members.find((m) => m.toLowerCase() === me.toLowerCase());
  const mine = self ? detail.members.get(self) : undefined;
  const unpaid = mine ? unpaidRounds(mine.paidMask, openRound(circle, now)) : [];
  const turn = circle.order.findIndex((a) => a.toLowerCase() === me.toLowerCase());
  const pot = circle.contribution * BigInt(circle.memberCount);

  if (unpaid.length > 0) {
    const r = unpaid[0];
    const paid = circle.members.filter((m) => ((detail.members.get(m)?.paidMask ?? 0) & (1 << r)) !== 0).length;
    return (
      <section className="rounded-2xl border border-gold-line bg-gold-50 p-5">
        <Eyebrow className="!text-gold-ink">Up next</Eyebrow>
        <p className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em]">
          Pay {usd(circle.contribution, { cents: false })} to {circle.name}
        </p>
        <p className="mt-0.5 text-[13px] text-muted">
          Round {r + 1} due {day(roundDeadline(circle, r))} · {paid} of {circle.memberCount} have paid
        </p>
        <ButtonLink href={`/c/${id}`} className="mt-4">
          Pay {usd(circle.contribution)}
        </ButtonLink>
        <p className="mt-2 text-center text-[12px] text-faint">{GAS_SPONSORED ? "No gas fees. " : ""}One Face ID confirmation.</p>
      </section>
    );
  }
  if (turn >= circle.nextRound) {
    return (
      <Panel className="flex items-center gap-3.5 !py-4">
        <svg viewBox="0 0 38 38" className="size-[38px] shrink-0" aria-hidden>
          <circle cx="19" cy="19" r="16" fill="none" stroke="var(--k-line)" strokeWidth="3" />
          <circle
            cx="19"
            cy="19"
            r="16"
            fill="none"
            stroke="var(--k-gold)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0.04, circle.nextRound / circle.rounds) * 100.5} 100.5`}
            transform="rotate(-90 19 19)"
          />
        </svg>
        <div className="min-w-0">
          <p className="font-semibold">{turn === circle.nextRound ? "This round's pot is yours" : `Your turn is round ${turn + 1}`}</p>
          <p className="truncate text-[13px] text-muted">
            {circle.name} · {day(roundDeadline(circle, turn))} · about {usd(pot, { cents: false })}
          </p>
        </div>
      </Panel>
    );
  }
  return null;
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
  const locked = goal.unlockTime > now;
  const sub = [
    goal.autosave.amount > 0n ? (goal.autosave.active ? `Autosave ${usd(goal.autosave.amount)}` : "Autosave paused") : null,
    locked ? `Locked until ${day(goal.unlockTime)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Link href={`/g/${goal.id}`} className="block rounded-2xl border border-line bg-card p-5 shadow-[var(--k-shadow)] transition-colors hover:border-adire-300">
      <div className="flex items-center gap-3">
        <span className="flex -space-x-1.5">
          {tickers.slice(0, 3).map((t, i) => (
            <StockMark key={`${t}-${i}`} ticker={t} size={30} />
          ))}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{goalTitle(tickers, goal.targetShares)}</p>
          {sub && <p className="truncate text-[12px] text-muted">{sub}</p>}
        </div>
      </div>
      <p className="mt-4 mb-2.5 text-[26px] font-semibold tracking-[-0.045em] tabular">{usd(value)}</p>
      {p !== undefined ? (
        <>
          <div className="h-1.5 overflow-hidden rounded-full bg-line2" aria-hidden>
            <div className="h-full rounded-full bg-accent" style={{ width: `${p * 100}%` }} />
          </div>
          <p className="mt-2 text-[12px] text-faint">{Math.round(p * 100)}% of the way there</p>
        </>
      ) : (
        <p className="text-[12px] text-faint">{locked ? "Can't be withdrawn until it unlocks" : "Add money any time"}</p>
      )}
    </Link>
  );
}
