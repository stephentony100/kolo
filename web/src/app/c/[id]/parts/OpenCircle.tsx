"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { encodeFunctionData, type Address } from "viem";
import { koloCirclesAbi } from "@kolo/shared";
import { SkyCard } from "@/components/SkyCard";
import { ActionBar, Button, ButtonLink, ListPanel, Notice, Panel, Row, StockMark } from "@/components/ui";
import { useKoloAuth } from "@/lib/auth";
import { CONTRACTS } from "@/lib/chain";
import { approveExact } from "@/lib/calls";
import { dayTime, shortAddress, usd } from "@/lib/format";
import { isOnboarded, useChainNow, useUsdcBalance, type CircleView } from "@/hooks/useKolo";
import { useKoloAction } from "@/hooks/useKoloAction";
import { every, memberLabel, same, useTerms, type Detail } from "./shared";

// ---------------------------------------------------------------- terms

/** The deal in plain words: what each person puts in, the pot, the deposit and what the pot buys. */
export function Terms({ circle, title }: { circle: CircleView; title?: string }) {
  const { freq, deposit, basket, pot } = useTerms(circle);
  const rows = (
    <>
      <div className="divide-y divide-line2">
        <Row label="Each person puts in" value={`${usd(circle.contribution)} ${freq}`} />
        <Row label="Each pot" value={usd(pot)} />
        <Row label="Security deposit" value={deposit > 0n ? `${usd(deposit)}, returned at the end` : "None"} />
      </div>
      <p className="mt-4 text-[14px] text-muted">The pot buys</p>
      <ul className="mt-2 space-y-2">
        {basket.map((b) => (
          <li key={b.stockIdx} className="flex items-center gap-3">
            <StockMark ticker={b.quote?.ticker ?? "?"} size={30} />
            <span className="flex-1">{b.quote?.name}</span>
            <span className="font-semibold tabular">{b.weightBps / 100}%</span>
          </li>
        ))}
      </ul>
    </>
  );
  if (!title) return rows;
  return (
    <ListPanel title={title}>
      <div className="px-5 py-3">{rows}</div>
    </ListPanel>
  );
}

// ---------------------------------------------------------------- invite (not a member yet)

/** Joining a circle: approve exactly the security deposit (if there is one), then join. */
function joinCalls(circle: CircleView, deposit: bigint) {
  const calls = [];
  if (deposit > 0n) calls.push(approveExact(CONTRACTS.usdc, CONTRACTS.circles, deposit));
  calls.push({
    to: CONTRACTS.circles,
    data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "join", args: [circle.id] }),
  });
  return calls;
}

/**
 * The page a WhatsApp invite opens. Tablet and up: the sky with the circle's facts on the left, the Join card on the
 * right. Phone: the same content in one column with Join pinned above the fold (≤2 taps to join).
 */
export function JoinView({ circle, me }: { circle: CircleView; me?: Address }) {
  const auth = useKoloAuth();
  const action = useKoloAction();
  const { deposit, pot, basket } = useTerms(circle);
  const { data: balance } = useUsdcBalance(me);
  const full = circle.memberCount >= circle.maxMembers;

  async function join() {
    if (auth.status === "signed-out") await auth.createAccount();
    await action.run(joinCalls(circle, deposit));
  }

  return (
    <div className="grid gap-4 pt-1 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-6 md:pt-0 xl:grid-cols-[minmax(0,1.25fr)_420px]">
      <InviteSky
        className="min-h-[248px] md:min-h-[520px]"
        name={circle.name}
        organizer={circle.organizer}
        period={circle.period}
        contribution={circle.contribution}
        pot={pot}
        joined={circle.memberCount}
        maxMembers={circle.maxMembers}
        basket={basket.map((b) => ({ stockIdx: b.stockIdx, ticker: b.quote?.ticker, weightBps: b.weightBps }))}
      />

      {/* phone: the terms are their own panel and Join is pinned; tablet up: one Join card */}
      <section className="flex flex-col md:rounded-2xl md:border md:border-line md:bg-card md:p-7 md:shadow-[var(--k-shadow)]">
        <h2 className="hidden text-[20px] font-semibold tracking-[-0.03em] md:block">Join this circle</h2>
        <p className="hidden text-[14px] text-muted md:mt-1 md:block">
          Everyone puts in the same amount each round, and each round one person receives the whole pot as US stocks.
        </p>
        <div className="rounded-2xl border border-line bg-card p-5 shadow-[var(--k-shadow)] md:mt-5 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none">
          <Terms circle={circle} />
        </div>
        <p className="mt-3 px-1 text-[14px] text-muted md:mt-4 md:px-0">
          Like any ajo, this works on trust: someone paid early who then stops paying is only covered by their
          deposit. Join circles with people you know.
        </p>
        <div className="md:mt-auto">
          <ActionBar withNav={auth.status === "signed-in"}>
            {full ? (
              <Notice>This circle is full. Ask the organizer to start a new one.</Notice>
            ) : (
              <>
                {auth.status === "signed-in" && deposit > 0n && balance !== undefined && balance < deposit && (
                  <Notice tone="warn">
                    You need {usd(deposit)} USDC on Base for the deposit.{" "}
                    <a href="/deposit" className="font-semibold underline">Add USDC</a>
                  </Notice>
                )}
                {action.error && <Notice tone="error">{action.error}</Notice>}
                <Button onClick={join} busy={action.busy || auth.pending}>
                  {auth.status === "signed-in"
                    ? deposit > 0n
                      ? `Join and pay ${usd(deposit)} deposit`
                      : "Join circle"
                    : "Create account and join"}
                </Button>
                <p className="text-center text-[13px] text-muted">
                  By joining you confirm you&apos;re not a US person. Payouts are tokenized stocks issued by Coinbase and can
                  go down as well as up.
                </p>
              </>
            )}
          </ActionBar>
        </div>
      </section>
    </div>
  );
}

/**
 * The circle as an invite shows it: name, organizer, the three facts and what the pot buys, over the sky. Used by the
 * invite page and, `compact`, by the live preview on "Start a circle".
 */
export function InviteSky({
  name,
  organizer,
  period,
  contribution,
  pot,
  joined,
  maxMembers,
  basket,
  compact,
  className = "",
}: {
  name: string;
  organizer?: string;
  period: number;
  contribution: bigint;
  pot: bigint;
  joined: number;
  maxMembers: number;
  basket: { stockIdx: number; ticker?: string; weightBps: number }[];
  compact?: boolean;
  className?: string;
}) {
  const Title = compact ? "p" : "h1";
  return (
    <SkyCard className={className}>
      <div className={`flex h-full min-h-[inherit] flex-col px-5 pt-5 ${compact ? "pb-16" : "pb-16 md:px-8 md:pt-8 md:pb-20"}`}>
        <p className="text-[13px] text-white/75">Savings circle on Kolo</p>
        <Title
          className={`mt-1.5 leading-[1.05] font-semibold tracking-[-0.05em] break-words !text-white ${compact ? "text-[28px]" : "text-[32px] md:text-[44px]"}`}
        >
          {name}
        </Title>
        {organizer && (
          <p className="mt-2 text-[14px] text-white/80">
            Organized by <span className="font-mono text-[13px]">{shortAddress(organizer)}</span>
          </p>
        )}
        <div className={`mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/20 bg-white/10 backdrop-blur-md ${compact ? "" : "md:mt-8"}`}>
          <Fact label={every(period)} value={usd(contribution)} compact={compact} />
          <Fact label="each pot" value={usd(pot, { cents: false })} compact={compact} />
          <Fact label="joined" value={`${joined} of ${maxMembers}`} compact={compact} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {basket.map((b) => (
            <span
              key={b.stockIdx}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 py-0.5 pr-2.5 pl-1 text-[12px] font-medium text-white backdrop-blur-md"
            >
              <StockMark ticker={b.ticker ?? "?"} size={16} />
              {b.weightBps / 100}% {b.ticker}
            </span>
          ))}
        </div>
      </div>
    </SkyCard>
  );
}

function Fact({ label, value, compact }: { label: string; value: string; compact?: boolean }) {
  return (
    <div className={`bg-[#0b0f2e]/20 px-3 py-2.5 ${compact ? "" : "md:px-4 md:py-3.5"}`}>
      <p className={`text-[18px] leading-tight font-semibold tracking-[-0.03em] text-white tabular ${compact ? "" : "md:text-[24px]"}`}>{value}</p>
      <p className="text-[12px] text-white/75">{label}</p>
    </div>
  );
}

// ---------------------------------------------------------------- waiting room (members, before the start)

/** Notices for a member while the circle fills up. */
export function OpenNotices({ circle, me }: { circle: CircleView; me?: Address }) {
  const created = useSearchParams().get("created") === "1";
  const isOrganizer = same(circle.organizer, me);
  if (!created && isOrganizer && isOnboarded()) return null;
  return (
    <div className="flex flex-col gap-3">
      {created && <Notice>Your circle is ready. Invite people with the link below.</Notice>}
      {!created && !isOrganizer && (
        <Notice>You&apos;re in. The organizer starts the circle once everyone has joined.</Notice>
      )}
      {!isOnboarded() && (
        <ButtonLink href={`/onboarding?next=/c/${circle.id}`} variant="secondary">
          Finish setting up your account
        </ButtonLink>
      )}
    </div>
  );
}

/**
 * For an organizer who isn't saving in their own circle (they turned off "I'm saving in this circle too"): says so,
 * and lets them join as a member before the start, the same join an invite does.
 */
export function OrganizerJoin({ circle, me }: { circle: CircleView; me: Address }) {
  const action = useKoloAction();
  const { deposit } = useTerms(circle);
  const { data: balance } = useUsdcBalance(me);
  const full = circle.memberCount >= circle.maxMembers;
  return (
    <Panel>
      <p className="font-semibold">You&apos;re only organizing</p>
      <p className="mt-1 text-[14px] text-muted">
        {full
          ? "You don't pay in or receive a pot. The circle is full, so there's no room for you to join."
          : "You don't pay in or receive a pot. To save in this circle too, join it before you start."}
      </p>
      {!full && (
        <div className="mt-4 space-y-2">
          {deposit > 0n && balance !== undefined && balance < deposit && (
            <Notice tone="warn">
              You need {usd(deposit)} USDC on Base for the deposit.{" "}
              <a href="/deposit" className="font-semibold underline">Add USDC</a>
            </Notice>
          )}
          {action.error && <Notice tone="error">{action.error}</Notice>}
          <Button variant="secondary" onClick={() => action.run(joinCalls(circle, deposit))} busy={action.busy}>
            {deposit > 0n ? `Join and pay ${usd(deposit)} deposit` : "Join circle"}
          </Button>
          <p className="text-center text-[12px] text-faint">
            By joining you confirm you&apos;re not a US person. Payouts are tokenized stocks issued by Coinbase and can go
            down as well as up.
          </p>
        </div>
      )}
    </Panel>
  );
}

export function LeaveButton({ circle }: { circle: CircleView }) {
  const action = useKoloAction();
  const { deposit } = useTerms(circle);
  async function leave() {
    await action.run([
      { to: CONTRACTS.circles, data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "leave", args: [circle.id] }) },
    ]);
  }
  return (
    <div className="text-center">
      <Button variant="quiet" onClick={leave} disabled={action.busy}>
        Leave circle{deposit > 0n ? " and get my deposit back" : ""}
      </Button>
      {action.error && <p className="mt-1 text-[13px] text-missed">{action.error}</p>}
    </div>
  );
}

/** Next valid first deadlines: Mon–Wed, 20:00 UTC, at least 1 day out, within period + 7 days. */
function deadlineOptions(now: number, period: number): number[] {
  const out: number[] = [];
  const dayStart = Math.floor(now / 86400) * 86400;
  for (let d = 1; d <= 14 && out.length < 4; d++) {
    const t = dayStart + d * 86400 + 20 * 3600;
    const dow = (Math.floor(t / 86400) + 4) % 7; // 0 = Sunday
    if (dow >= 1 && dow <= 3 && t >= now + 86400 && t <= now + period + 7 * 86400) out.push(t);
  }
  return out;
}

/** Organizer only: set the payout order, pick the first deadline, start (or cancel) the circle. */
export function Organize({ circle, detail, me }: { circle: CircleView; detail: Detail; me: Address }) {
  const now = useChainNow();
  const action = useKoloAction();
  const [order, setOrder] = useState<Address[] | null>(null);
  const current = order ?? circle.order;
  const options = deadlineOptions(now, circle.period);
  const [first, setFirst] = useState<number | null>(null);
  const chosen = first ?? options[0];
  const orderChanged = order !== null && order.join() !== circle.order.join();

  function move(i: number, dir: -1 | 1) {
    const next = [...current];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  }

  async function start() {
    const calls = [];
    if (orderChanged)
      calls.push({
        to: CONTRACTS.circles,
        data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "setPayoutOrder", args: [circle.id, current] }),
      });
    calls.push({
      to: CONTRACTS.circles,
      data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "start", args: [circle.id, chosen] }),
    });
    await action.run(calls);
  }

  async function cancel() {
    await action.run([
      { to: CONTRACTS.circles, data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "cancel", args: [circle.id] }) },
    ]);
  }

  return (
    <ListPanel title="Start the circle" aside="Only you can do this">
      <div className="grid gap-6 p-5 md:grid-cols-2">
        <div>
          <p className="font-semibold">Payout order</p>
          <p className="mt-0.5 text-[14px] text-muted">Who receives the pot first. Locked once you start.</p>
          <ol className="mt-3 space-y-2">
            {current.map((a, i) => (
              <li key={a} className="flex items-center gap-3 rounded-xl border border-line2 bg-bg2 px-3 py-2">
                <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent">{i + 1}</span>
                <span className={`flex-1 ${same(a, me) ? "font-semibold" : "font-mono text-[13px]"}`}>{memberLabel(a, me)}</span>
                <button
                  type="button"
                  aria-label="Move up"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  className="rounded-full px-2 py-1 text-accent disabled:opacity-30"
                >
                  ▲
                </button>
                <button
                  type="button"
                  aria-label="Move down"
                  onClick={() => move(i, 1)}
                  disabled={i === current.length - 1}
                  className="rounded-full px-2 py-1 text-accent disabled:opacity-30"
                >
                  ▼
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <p className="font-semibold">First contribution due</p>
          <p className="mt-0.5 text-[14px] text-muted">
            Deadlines fall Monday to Wednesday so payouts and missed-payment cover never wait over a weekend market close.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {options.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFirst(t)}
                aria-pressed={chosen === t}
                className={`rounded-xl border px-3 py-2.5 text-[15px] transition-colors ${
                  chosen === t ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line bg-card hover:bg-bg2"
                }`}
              >
                {dayTime(t)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="space-y-3 p-5">
        {circle.memberCount < 2 && <Notice>At least 2 people need to join before you can start.</Notice>}
        {action.error && <Notice tone="error">{action.error}</Notice>}
        <div className="flex flex-col items-center gap-2 md:flex-row md:justify-between">
          <Button variant="quiet" onClick={cancel} disabled={action.busy} className="order-2 md:order-1">
            {circle.memberCount > 0 ? "Cancel circle and refund deposits" : "Cancel circle"}
          </Button>
          <Button onClick={start} busy={action.busy} disabled={circle.memberCount < 2 || !chosen} className="order-1 md:order-2 md:!w-auto">
            {circle.memberCount < 2 ? "Start circle" : `Start circle with ${circle.memberCount} people`}
          </Button>
        </div>
      </div>
      {detail.isLoading && null}
    </ListPanel>
  );
}
