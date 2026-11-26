"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { encodeFunctionData, erc20Abi, type Address } from "viem";
import { koloCirclesAbi } from "@kolo/shared";
import { AppShell } from "@/components/AppShell";
import { ActionBar, Button, ButtonLink, Notice, Panel, Row, StockMark } from "@/components/ui";
import { RotationRing, type Slot } from "@/components/RotationRing";
import { Reminders } from "@/components/Reminders";
import { useKoloAuth } from "@/lib/auth";
import { basescanTx, CONTRACTS, IS_LOCAL } from "@/lib/chain";
import { approveExact } from "@/lib/calls";
import { day, dayTime, relative, shortAddress, usd } from "@/lib/format";
import {
  isOnboarded,
  STATUS,
  useChainNow,
  useCircle,
  useCircleDetail,
  usePayouts,
  useStocks,
  useUsdcBalance,
  useRecap,
  useWaitingReason,
  type CircleView,
  type MemberState,
} from "@/hooks/useKolo";
import { useKoloAction } from "@/hooks/useKoloAction";

const GRACE = 48 * 3600;

export function CircleScreen({ idParam }: { idParam: string }) {
  const id = /^\d{1,12}$/.test(idParam) ? BigInt(idParam) : undefined;
  const { circle, notFound } = useCircle(id);
  const detail = useCircleDetail(circle);
  const auth = useKoloAuth();

  if (id === undefined || notFound)
    return (
      <AppShell back="/">
        <Panel className="mt-10 text-center">
          <p className="font-bold">This circle doesn&apos;t exist</p>
          <p className="mt-1 text-muted">Check the link with whoever sent it to you.</p>
        </Panel>
      </AppShell>
    );
  if (!circle) return <AppShell back="/"><div className="mt-10 h-72 animate-pulse rounded-3xl bg-white" /></AppShell>;

  const me = auth.address;
  const myState = me ? detail.members.get(me) : undefined;
  const isMember = Boolean(myState?.isMember);

  return (
    <AppShell back="/">
      <h1 className="mt-2 text-[30px] font-extrabold">{circle.name}</h1>
      <p className="text-muted">
        Organized by {me && circle.organizer === me ? "you" : shortAddress(circle.organizer)}
      </p>
      {circle.status === STATUS.OPEN && <OpenCircle circle={circle} detail={detail} isMember={isMember} me={me} />}
      {circle.status === STATUS.ACTIVE && <ActiveCircle circle={circle} detail={detail} me={me} myState={myState} />}
      {circle.status === STATUS.CLOSED && (
        <Panel className="mt-6">
          <p className="font-bold">This circle has finished</p>
          <p className="mt-1 text-muted">Every round was paid out. Whatever was left of each security deposit went back to its owner.</p>
        </Panel>
      )}
      {circle.status === STATUS.ABANDONED && (
        <Panel className="mt-6">
          <p className="font-bold">This circle ended early</p>
          <p className="mt-1 text-muted">
            Its stocks couldn&apos;t be bought for over two weeks (for example, a stock&apos;s price was paused for good), so
            the money collected for each round was paid to that round&apos;s recipient in USDC and deposits were returned.
          </p>
        </Panel>
      )}
      {circle.status === STATUS.CANCELLED && (
        <Panel className="mt-6">
          <p className="font-bold">This circle was cancelled before it started</p>
          <p className="mt-1 text-muted">Everyone&apos;s deposit was returned.</p>
        </Panel>
      )}
      {(circle.status === STATUS.ACTIVE || circle.status === STATUS.CLOSED || circle.status === STATUS.ABANDONED) && (
        <PayoutHistory circle={circle} me={me} />
      )}
    </AppShell>
  );
}

// ---------------------------------------------------------------- shared bits

function useTerms(circle: CircleView) {
  const { quotes } = useStocks();
  const freq = circle.period === 7 * 86400 ? "a week" : `every ${circle.period / (7 * 86400)} weeks`;
  const deposit = circle.contribution * BigInt(circle.depositRounds);
  const basket = circle.basket.map((b) => ({ ...b, quote: quotes[b.stockIdx] }));
  return { freq, deposit, basket };
}

function Terms({ circle }: { circle: CircleView }) {
  const { freq, deposit, basket } = useTerms(circle);
  const size = circle.status === STATUS.OPEN ? circle.maxMembers : circle.rounds;
  return (
    <Panel className="mt-4">
      <div className="divide-y divide-line">
        <Row label="Each person puts in" value={`${usd(circle.contribution)} ${freq}`} />
        <Row label="Each pot" value={usd(circle.contribution * BigInt(size))} />
        <Row label="Security deposit" value={deposit > 0n ? `${usd(deposit)}, returned at the end` : "None"} />
      </div>
      <p className="mt-4 text-muted">The pot buys</p>
      <ul className="mt-2 space-y-2">
        {basket.map((b) => (
          <li key={b.stockIdx} className="flex items-center gap-3">
            <StockMark ticker={b.quote?.ticker ?? "?"} size={32} />
            <span className="flex-1">{b.quote?.name}</span>
            <span className="font-bold tabular">{b.weightBps / 100}%</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function memberLabel(a: Address, me?: Address) {
  return me && a.toLowerCase() === me.toLowerCase() ? "You" : shortAddress(a);
}

// ---------------------------------------------------------------- OPEN: invite + waiting room

function OpenCircle({
  circle,
  detail,
  isMember,
  me,
}: {
  circle: CircleView;
  detail: ReturnType<typeof useCircleDetail>;
  isMember: boolean;
  me?: Address;
}) {
  const auth = useKoloAuth();
  const action = useKoloAction();
  const created = useSearchParams().get("created") === "1";
  const { deposit } = useTerms(circle);
  const { data: balance } = useUsdcBalance(me);
  const isOrganizer = me !== undefined && circle.organizer.toLowerCase() === me.toLowerCase();
  const full = circle.memberCount >= circle.maxMembers;

  const slots: Slot[] = Array.from({ length: circle.maxMembers }, (_, i) => ({
    position: i + 1,
    state: i < circle.order.length ? "paid-out" : "upcoming",
    isMe: Boolean(me && circle.order[i]?.toLowerCase() === me.toLowerCase()),
  }));

  async function join() {
    if (auth.status === "signed-out") await auth.createAccount();
    const calls = [];
    if (deposit > 0n) calls.push(approveExact(CONTRACTS.usdc, CONTRACTS.circles, deposit));
    calls.push({
      to: CONTRACTS.circles,
      data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "join", args: [circle.id] }),
    });
    await action.run(calls);
  }

  async function leave() {
    await action.run([
      { to: CONTRACTS.circles, data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "leave", args: [circle.id] }) },
    ]);
  }

  return (
    <>
      <div className="mt-6">
        <RotationRing slots={slots}>
          <p className="font-display text-4xl font-extrabold tabular">{circle.memberCount}</p>
          <p className="text-[15px] text-muted">of {circle.maxMembers} joined</p>
        </RotationRing>
      </div>
      <Terms circle={circle} />
      {!isMember && (
        <p className="mt-3 px-1 text-[14px] text-muted">
          Like any ajo, this works on trust: someone paid early who then stops paying is only covered by their
          deposit. Join circles with people you know.
        </p>
      )}

      {!isMember && (
        <ActionBar withNav={auth.status === "signed-in"}>
          {full ? (
            <Notice>This circle is full. Ask the organizer to start a new one.</Notice>
          ) : (
            <>
              {auth.status === "signed-in" && deposit > 0n && balance !== undefined && balance < deposit && (
                <Notice tone="warn">
                  You need {usd(deposit)} USDC on Base for the deposit.{" "}
                  <a href="/deposit" className="font-bold underline">Add USDC</a>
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
      )}

      {isMember && (
        <>
          {created && <div className="mt-5"><Notice tone="ok">Your circle is ready. Invite people with the link below.</Notice></div>}
          {!created && !isOrganizer && (
            <div className="mt-5">
              <Notice tone="ok">You&apos;re in. The organizer starts the circle once everyone has joined.</Notice>
            </div>
          )}
          {!isOnboarded() && (
            <div className="mt-3">
              <ButtonLink href={`/onboarding?next=/c/${circle.id}`} variant="secondary">
                Finish setting up your account
              </ButtonLink>
            </div>
          )}
          <Invite circle={circle} />
          {isOrganizer ? (
            <Organize circle={circle} detail={detail} me={me!} />
          ) : (
            <div className="mt-4 text-center">
              <Button variant="quiet" onClick={leave} disabled={action.busy}>
                Leave circle{deposit > 0n ? " and get my deposit back" : ""}
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function Invite({ circle }: { circle: CircleView }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/c/${circle.id}` : `/c/${circle.id}`;
  const text = `Join my savings circle "${circle.name}" on Kolo. We each put in ${usd(circle.contribution)} and take turns receiving the pot as US stocks: ${url}`;
  return (
    <Panel className="mt-4">
      <p className="font-bold">Invite people</p>
      <p className="mt-1 break-all text-[15px] text-muted">{url}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-2xl bg-[#1f7a4d] px-4 py-3.5 text-center font-bold text-white"
        >
          Share on WhatsApp
        </a>
        <Button
          variant="secondary"
          className="!py-3.5"
          onClick={async () => {
            if (navigator.share) await navigator.share({ title: circle.name, text, url }).catch(() => {});
            else {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            }
          }}
        >
          {copied ? "Link copied" : "More options"}
        </Button>
      </div>
    </Panel>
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

function Organize({ circle, detail, me }: { circle: CircleView; detail: ReturnType<typeof useCircleDetail>; me: Address }) {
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
    <Panel className="mt-4">
      <p className="font-bold">Payout order</p>
      <p className="mt-1 text-[14px] text-muted">Who receives the pot first. Locked once you start.</p>
      <ol className="mt-3 space-y-2">
        {current.map((a, i) => (
          <li key={a} className="flex items-center gap-3 rounded-2xl bg-paper px-3 py-2">
            <span className="grid size-7 place-items-center rounded-full bg-adire-100 font-display font-bold text-adire-800">{i + 1}</span>
            <span className="flex-1 tabular">{memberLabel(a, me)}</span>
            <button type="button" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0} className="rounded-full px-2 py-1 text-adire-600 disabled:opacity-30">
              ▲
            </button>
            <button type="button" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === current.length - 1} className="rounded-full px-2 py-1 text-adire-600 disabled:opacity-30">
              ▼
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-5 font-bold">First contribution due</p>
      <p className="mt-1 text-[14px] text-muted">
        Deadlines fall Monday to Wednesday so payouts and missed-payment cover never wait over a weekend market close.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {options.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFirst(t)}
            aria-pressed={chosen === t}
            className={`rounded-2xl border px-3 py-2.5 text-[15px] ${chosen === t ? "border-adire-800 bg-adire-50 font-bold text-adire-800" : "border-line bg-white"}`}
          >
            {dayTime(t)}
          </button>
        ))}
      </div>
      <div className="mt-5 space-y-3">
        {circle.memberCount < 2 && <Notice>At least 2 people need to join before you can start.</Notice>}
        {action.error && <Notice tone="error">{action.error}</Notice>}
        <Button onClick={start} busy={action.busy} disabled={circle.memberCount < 2 || !chosen}>
          Start circle with {circle.memberCount} {circle.memberCount === 1 ? "person" : "people"}
        </Button>
        <div className="text-center">
          <Button variant="quiet" onClick={cancel} disabled={action.busy}>
            Cancel circle and refund deposits
          </Button>
        </div>
      </div>
      {detail.isLoading && null}
    </Panel>
  );
}

// ---------------------------------------------------------------- ACTIVE: rounds, contributions

function openRound(circle: CircleView, now: number) {
  if (now < circle.firstDeadline) return 0;
  return Math.min(circle.rounds - 1, Math.floor((now - circle.firstDeadline) / circle.period) + 1);
}

function ActiveCircle({
  circle,
  detail,
  me,
  myState,
}: {
  circle: CircleView;
  detail: ReturnType<typeof useCircleDetail>;
  me?: Address;
  myState?: MemberState;
}) {
  const now = useChainNow();
  const action = useKoloAction();
  const { data: balance } = useUsdcBalance(me);
  const { data: payouts } = usePayouts(circle.id);
  const current = Math.min(circle.nextRound, circle.rounds - 1);
  const allDone = circle.nextRound >= circle.rounds;
  const round = detail.rounds[current];
  const recipient = circle.order[current];
  const heldRounds = new Set((payouts ?? []).filter((p) => p.held).map((p) => p.round));

  const slots: Slot[] = circle.order.map((a, i) => ({
    position: i + 1,
    state: i < circle.nextRound ? (heldRounds.has(i) ? "held" : "paid-out") : i === circle.nextRound ? "turn" : "upcoming",
    isMe: Boolean(me && a.toLowerCase() === me.toLowerCase()),
  }));

  const open = openRound(circle, now);
  const unpaid = myState
    ? Array.from({ length: open + 1 }, (_, r) => r).filter((r) => (myState.paidMask & (1 << r)) === 0)
    : [];

  async function pay(r: number) {
    await action.run([
      approveExact(CONTRACTS.usdc, CONTRACTS.circles, circle.contribution),
      {
        to: CONTRACTS.circles,
        data: encodeFunctionData({ abi: koloCirclesAbi, functionName: "contribute", args: [circle.id, r] }),
      },
    ]);
  }

  const deadlinePassed = round && now >= round.deadline;
  const waitingForExecution = !allDone && deadlinePassed && !round.executed;
  const { data: waiting } = useWaitingReason(waitingForExecution ? `circle:${circle.id}:round:${current}` : undefined);

  return (
    <>
      <div className="mt-6">
        <RotationRing slots={slots}>
          {allDone ? (
            <>
              <p className="font-display text-2xl font-extrabold">All paid out</p>
              <p className="text-[15px] text-muted">Deposits return when the circle closes</p>
            </>
          ) : (
            <>
              <p className="text-[14px] text-muted">Round {current + 1} of {circle.rounds}</p>
              <p className="font-display text-4xl font-extrabold tabular">{usd(round?.pending ?? 0n)}</p>
              <p className="text-[15px] text-muted">
                in the pot for {recipient && me && recipient.toLowerCase() === me.toLowerCase() ? "you" : `#${current + 1}`}
              </p>
            </>
          )}
        </RotationRing>
      </div>

      {/* Your part */}
      {myState?.isMember && (
        <div className="mt-4 space-y-3">
          {myState.owed > 0 && (
            <Notice tone="error">
              You&apos;re behind on {myState.owed} {myState.owed === 1 ? "round" : "rounds"}. Your payout is held in stock
              until you catch up, then it&apos;s sent to you straight away.
            </Notice>
          )}
          {unpaid.map((r) => {
            const late = detail.rounds[r] && now > detail.rounds[r].deadline;
            return (
              <Panel key={r} className="flex items-center gap-4">
                <div className="flex-1">
                  <p className="font-bold">
                    Round {r + 1}: {usd(circle.contribution)}
                  </p>
                  <p className={`text-[14px] ${late ? "text-missed" : "text-muted"}`}>
                    {detail.rounds[r]?.deadline
                      ? late
                        ? now < detail.rounds[r].deadline + GRACE
                          ? `Late. Pay by ${dayTime(detail.rounds[r].deadline + GRACE)} to avoid a missed payment`
                          : "Missed. Paying now catches you up"
                        : `Due ${relative(detail.rounds[r].deadline, now)}, ${day(detail.rounds[r].deadline)}`
                      : ""}
                  </p>
                </div>
                <div className="w-32">
                  <Button onClick={() => pay(r)} busy={action.busy} disabled={balance !== undefined && balance < circle.contribution} className="!px-3 !py-3">
                    Pay
                  </Button>
                </div>
              </Panel>
            );
          })}
          {unpaid.length > 0 && balance !== undefined && balance < circle.contribution && (
            <Notice tone="warn">
              You have {usd(balance)} USDC. <a href="/deposit" className="font-bold underline">Add USDC</a> to pay.
            </Notice>
          )}
          {unpaid.length === 0 && !allDone && (
            <Notice tone="ok">You&apos;re paid up. Next contribution opens {day(circle.firstDeadline + open * circle.period)}.</Notice>
          )}
          {action.error && <Notice tone="error">{action.error}</Notice>}
          {waitingForExecution && (
            <Notice tone={waiting ? "warn" : "info"}>
              {waiting
                ? `Payout waiting: ${waiting.reason}`
                : "The deadline has passed. The pot is being bought into stocks now. If US markets are closed, it waits for a fresh price and pays out as soon as one arrives."}
            </Notice>
          )}
          <Reminders address={me} />
        </div>
      )}

      <WeeklyRecap id={circle.id} />
      <Terms circle={circle} />
      <Rounds circle={circle} detail={detail} me={me} now={now} />
      <Members circle={circle} detail={detail} me={me} />
    </>
  );
}

function Rounds({ circle, detail, me, now }: { circle: CircleView; detail: ReturnType<typeof useCircleDetail>; me?: Address; now: number }) {
  return (
    <>
      <h2 className="mt-8 mb-3 text-xl font-bold">Rounds</h2>
      <ol className="space-y-2">
        {circle.order.map((recipient, r) => {
          const rd = detail.rounds[r];
          const paidCount = circle.members.filter((m) => ((detail.members.get(m)?.paidMask ?? 0) & (1 << r)) !== 0).length;
          const state = rd?.executed
            ? "Paid out"
            : r === circle.nextRound
              ? rd && now >= rd.deadline
                ? "Paying out"
                : "Collecting"
              : "Upcoming";
          return (
            <li key={r} className={`rounded-2xl px-4 py-3 ${r === circle.nextRound ? "bg-gold-50" : "bg-white"}`}>
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold">
                  {r + 1}. {memberLabel(recipient, me)}
                </span>
                <span className="text-[14px] text-muted">{state}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[14px] text-muted">
                <span>{rd?.deadline ? day(rd.deadline) : ""}</span>
                <span className="tabular">
                  {paidCount} of {circle.members.length} paid
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Members({ circle, detail, me }: { circle: CircleView; detail: ReturnType<typeof useCircleDetail>; me?: Address }) {
  const isOrganizer = me !== undefined && circle.organizer.toLowerCase() === me.toLowerCase();
  const [funding, setFunding] = useState<Address | null>(null);
  return (
    <>
      <h2 className="mt-8 mb-3 text-xl font-bold">Members</h2>
      <Panel className="divide-y divide-line p-0">
        {circle.order.map((a, i) => {
          const m = detail.members.get(a);
          return (
            <div key={a} className="px-5 py-3">
              <div className="flex items-center gap-3">
                <span className="grid size-8 place-items-center rounded-full bg-adire-50 font-display font-bold text-adire-800">{i + 1}</span>
                <span className="flex-1 tabular">{memberLabel(a, me)}</span>
                {m && m.missed > 0 ? (
                  <span className="rounded-full bg-missed-50 px-2.5 py-1 text-[13px] font-bold text-missed">
                    {m.missed} missed
                  </span>
                ) : (
                  <span className="rounded-full bg-paid-50 px-2.5 py-1 text-[13px] font-bold text-paid">On track</span>
                )}
              </div>
              {isOrganizer && a.toLowerCase() !== me?.toLowerCase() && (
                <div className="mt-2 pl-11">
                  {funding === a ? (
                    <FundMember to={a} onDone={() => setFunding(null)} />
                  ) : (
                    <button type="button" onClick={() => setFunding(a)} className="text-[14px] font-bold text-adire-600">
                      Send them USDC
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </Panel>
    </>
  );
}

/** Organizer-assisted funding: send USDC to a member's address so they can make their first contribution. */
function FundMember({ to, onDone }: { to: Address; onDone: () => void }) {
  const action = useKoloAction();
  const [amount, setAmount] = useState("5");
  async function send() {
    const raw = BigInt(Math.round(Number(amount) * 1e6));
    if (raw <= 0n) return;
    const ok = await action.run([
      { to: CONTRACTS.usdc, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, raw] }) },
    ]);
    if (ok) onDone();
  }
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted">$</span>
      <input
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
        aria-label="Amount of USDC to send"
        className="w-20 rounded-xl border border-line px-3 py-2"
      />
      <button type="button" onClick={send} disabled={action.busy} className="rounded-xl bg-adire-800 px-4 py-2 font-bold text-white disabled:opacity-50">
        {action.busy ? "Sending" : "Send"}
      </button>
      <button type="button" onClick={onDone} className="px-2 text-muted">
        Cancel
      </button>
      {action.error && <span className="text-[13px] text-missed">{action.error}</span>}
    </div>
  );
}

function PayoutHistory({ circle, me }: { circle: CircleView; me?: Address }) {
  const { data } = usePayouts(circle.id);
  const { quotes } = useStocks();
  if (!data || data.length === 0) return null;
  return (
    <>
      <h2 className="mt-8 mb-3 text-xl font-bold">Payouts</h2>
      <Panel className="divide-y divide-line p-0">
        {data.map((p, i) => (
          <div key={p.tx + p.round} className="px-5 py-3">
            <div className="flex items-center justify-between">
              <span className="font-bold">
                {data.slice(0, i).some((q) => q.round === p.round)
                  ? `Rest of round ${p.round + 1} to ${memberLabel(p.recipient, me)}`
                  : `Round ${p.round + 1} to ${memberLabel(p.recipient, me)}`}
              </span>
              <span className="tabular">{usd(p.usdcIn)}</span>
            </div>
            <p className="text-[14px] text-muted">
              {circle.basket
                .map((b, i) => `${(Number(p.outs[i] ?? 0n) / 1e8).toFixed(4)} ${quotes[b.stockIdx]?.ticker}`)
                .join(", ")}
              {p.held ? ". Held until they catch up." : ""}
            </p>
            {!IS_LOCAL && (
              <a href={basescanTx(p.tx)} target="_blank" rel="noreferrer" className="text-[14px] font-bold text-adire-600">
                View on Basescan
              </a>
            )}
          </div>
        ))}
      </Panel>
    </>
  );
}

function WeeklyRecap({ id }: { id: bigint }) {
  const { data } = useRecap(id);
  if (!data) return null;
  return (
    <Panel className="mt-4">
      <p className="text-[14px] font-bold text-muted">This week in your circle</p>
      <p className="mt-1">{data.text}</p>
      {data.ai && <p className="mt-2 text-[12px] text-muted">Written by Kolo&apos;s assistant from your circle&apos;s onchain activity.</p>}
    </Panel>
  );
}
