"use client";

import { use, useState } from "react";
import { useSearchParams } from "next/navigation";
import { encodeFunctionData } from "viem";
import { koloVaultAbi } from "@kolo/shared";
import { AppShell } from "@/components/AppShell";
import { Button, Notice, Panel, Row, StockMark } from "@/components/ui";
import { useKoloAuth } from "@/lib/auth";
import { CONTRACTS } from "@/lib/chain";
import { approveExact, type KoloCall } from "@/lib/calls";
import { day, dayTime, relative, shares, usd, valueUsdc } from "@/lib/format";
import {
  AUTOSAVE_FREQUENCIES,
  autosaveBudget,
  autosavesCovered,
  capRoom,
  goalTitle,
  raisedAllowance,
  targetProgress,
} from "@/lib/goals";
import { useChainNow, useStocks, useUsdcBalance, useWaitingReason, type StockQuote } from "@/hooks/useKolo";
import { useDepositQuote, useGoal, useVaultAllowance, useVaultLimits, type GoalView } from "@/hooks/useGoals";
import { useKoloAction } from "@/hooks/useKoloAction";

const AMOUNTS = [2, 5, 10];
const toRaw = (usdAmount: number) => BigInt(Math.round(usdAmount * 1e6));
const vaultCall = (functionName: string, args: readonly unknown[]): KoloCall => ({
  to: CONTRACTS.vault,
  data: encodeFunctionData({ abi: koloVaultAbi, functionName, args } as never),
});

export default function GoalPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = use(params).id;
  const id = /^\d{1,12}$/.test(raw) ? BigInt(raw) : undefined;
  const { goal, notFound } = useGoal(id);
  const { quotes } = useStocks();
  const auth = useKoloAuth();
  const now = useChainNow();
  const created = useSearchParams().get("created") === "1";

  if (id === undefined || notFound)
    return (
      <AppShell back="/">
        <Panel className="mt-10 text-center">
          <p className="font-bold">This goal doesn&apos;t exist</p>
        </Panel>
      </AppShell>
    );
  if (!goal) return <AppShell back="/"><div className="mt-10 h-72 animate-pulse rounded-3xl bg-white" /></AppShell>;

  const isOwner = auth.address?.toLowerCase() === goal.owner.toLowerCase();
  const tickers = goal.basket.map((b) => quotes[b.stockIdx]?.ticker ?? "");
  const holdings = goal.basket.map((b, i) => {
    const q = quotes[b.stockIdx];
    return { q, raw: goal.balances[i] ?? 0n, ui: goal.sharesUI[i] ?? 0n, value: q?.price ? valueUsdc(goal.balances[i] ?? 0n, q.price) : 0n };
  });
  const value = holdings.reduce((s, h) => s + h.value, 0n);
  const locked = now < goal.unlockTime;

  return (
    <AppShell back="/">
      <h1 className="mt-2 text-[30px] font-extrabold">{goalTitle(tickers, goal.targetShares)}</h1>
      <p className="text-muted">
        {goal.closed ? "Finished" : locked ? `Locked until ${day(goal.unlockTime)}` : goal.unlockTime ? "Unlocked" : "Withdraw any time"}
      </p>
      {created && (
        <div className="mt-4">
          <Notice tone="ok">Your goal is set up.</Notice>
        </div>
      )}

      <Panel className="mt-5">
        <p className="text-muted">Worth now</p>
        <p className="mt-1 font-display text-[44px] font-extrabold leading-none tabular">{usd(value)}</p>
        <p className="mt-3 text-[15px] text-muted">
          You&apos;ve put in <b className="text-ink tabular">{usd(goal.usdcIn)}</b>. Stocks can go down as well as up.
        </p>
        {goal.targetShares > 0n && holdings[0]?.q && <Progress goal={goal} lead={holdings[0].q} />}
      </Panel>

      <Panel className="mt-4 divide-y divide-line p-0">
        {holdings.map((h, i) => (
          <div key={i} className="flex items-center gap-3 px-5 py-4">
            <StockMark ticker={h.q?.ticker ?? "?"} />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{h.q?.ticker}</p>
              <p className="text-[14px] text-muted">{shares(h.raw, h.q?.multiplier)} shares</p>
            </div>
            <p className="font-bold tabular">{usd(h.value)}</p>
          </div>
        ))}
      </Panel>

      {goal.closed ? (
        <Panel className="mt-4">
          <p className="font-bold">This goal is finished</p>
          <p className="mt-1 text-muted">Its stocks were sent to your account.</p>
        </Panel>
      ) : isOwner ? (
        <>
          <AddMoney goal={goal} />
          <AutosavePanel goal={goal} now={now} />
          <Withdraw goal={goal} now={now} />
        </>
      ) : null}
    </AppShell>
  );
}

function Progress({ goal, lead }: { goal: GoalView; lead: StockQuote }) {
  const have = goal.sharesUI[0] ?? 0n;
  const p = targetProgress(have, goal.targetShares);
  const fmt = (v: bigint) => (Number(v) / 1e8).toLocaleString("en-US", { maximumFractionDigits: 4 });
  return (
    <div className="mt-5">
      <div className="flex items-baseline justify-between text-[15px]">
        <span className="font-bold">
          {fmt(have)} of {fmt(goal.targetShares)} {lead.ticker}
        </span>
        <span className="text-muted tabular">{Math.floor(p * 100)}%</span>
      </div>
      <div
        className="mt-2 h-3 overflow-hidden rounded-full bg-adire-50"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(p * 100)}
        aria-label={`Progress toward ${fmt(goal.targetShares)} ${lead.ticker} shares`}
      >
        <div className="h-full rounded-full bg-adire-800 transition-[width] duration-500" style={{ width: `${p * 100}%` }} />
      </div>
      {p >= 1 && <p className="mt-2 text-[15px] font-bold text-paid">Target reached. You can keep saving past it.</p>}
    </div>
  );
}

function AddMoney({ goal }: { goal: GoalView }) {
  const auth = useKoloAuth();
  const action = useKoloAction();
  const { data: balance } = useUsdcBalance(auth.address);
  const { data: allowance } = useVaultAllowance(auth.address);
  const limits = useVaultLimits();
  const [amount, setAmount] = useState(5);
  const amt = toRaw(amount);
  const quote = useDepositQuote(goal.basket, amt);
  const room = limits.perCap !== undefined ? capRoom(limits.perCap, goal.usdcIn) : undefined;
  const overCap = room !== undefined && amt > room;
  const short = balance !== undefined && amt > balance;

  async function add() {
    if (!quote.data?.ok) return;
    // Raise the vault allowance by this deposit only, so any autosave budget is left as it was.
    await action.run([
      approveExact(CONTRACTS.usdc, CONTRACTS.vault, raisedAllowance(allowance ?? 0n, amt)),
      vaultCall("deposit", [goal.id, amt, quote.data.minOuts]),
    ]);
  }

  return (
    <Panel className="mt-4">
      <p className="font-bold">Add money</p>
      <div className="mt-3 flex gap-2">
        {AMOUNTS.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAmount(a)}
            aria-pressed={amount === a}
            className={`flex-1 rounded-2xl border py-3 font-display text-xl font-bold ${amount === a ? "border-adire-800 bg-adire-800 text-white" : "border-line bg-white"}`}
          >
            ${a}
          </button>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {quote.data && !quote.data.ok && (
          <Notice tone="warn">
            {quote.data.reason} {goal.autosave.active ? "Your autosave will buy as soon as it can." : "Try again when buying reopens."}
          </Notice>
        )}
        {overCap && room !== undefined && (
          <Notice tone="error">
            During the beta a goal holds up to {usd(limits.perCap, { cents: false })}. This one can take {usd(room)} more.
          </Notice>
        )}
        {short && !overCap && (
          <Notice tone="warn">
            You have {usd(balance)} USDC. <a href="/deposit" className="font-bold underline">Add USDC</a>
          </Notice>
        )}
        {action.state === "done" && <Notice tone="ok">Added. Your shares are in the goal.</Notice>}
        {action.error && <Notice tone="error">{action.error}</Notice>}
        <Button onClick={add} busy={action.busy || quote.isFetching && !quote.data} disabled={!quote.data?.ok || overCap || short}>
          Buy {usd(amt)} of stock
        </Button>
      </div>
    </Panel>
  );
}

function AutosavePanel({ goal, now }: { goal: GoalView; now: number }) {
  const auth = useKoloAuth();
  const action = useKoloAction();
  const { data: allowance } = useVaultAllowance(auth.address);
  const limits = useVaultLimits();
  const { data: waiting } = useWaitingReason(goal.autosave.active ? `goal:${goal.id}:autosave` : undefined);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(5);
  const [freq, setFreq] = useState<number>(7);
  const a = goal.autosave;
  const has = a.amount > 0n;
  const covered = autosavesCovered(allowance ?? 0n, a.amount);
  const room = limits.perCap !== undefined ? capRoom(limits.perCap, goal.usdcIn) : 0n;
  const freqLabel = (days: number) => AUTOSAVE_FREQUENCIES.find((f) => f.days === days)?.label.toLowerCase() ?? `every ${days} days`;

  async function save() {
    const amt = toRaw(amount);
    await action.run([
      approveExact(CONTRACTS.usdc, CONTRACTS.vault, raisedAllowance(allowance ?? 0n, autosaveBudget(amt, room))),
      vaultCall("setAutosave", [goal.id, amt, freq * 86400, now]),
    ]);
    setEditing(false);
  }
  async function renew() {
    await action.run([approveExact(CONTRACTS.usdc, CONTRACTS.vault, raisedAllowance(allowance ?? 0n, autosaveBudget(a.amount, room)))]);
  }

  if (!has || editing)
    return (
      <Panel className="mt-4">
        <p className="font-bold">{has ? "Change autosave" : "Autosave"}</p>
        <p className="mt-1 text-[15px] text-muted">Kolo buys for you on a schedule, from your USDC. Pause any time.</p>
        <div className="mt-3 flex gap-2">
          {AMOUNTS.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setAmount(v)}
              aria-pressed={amount === v}
              className={`flex-1 rounded-2xl border py-2.5 font-display text-lg font-bold ${amount === v ? "border-adire-800 bg-adire-800 text-white" : "border-line bg-white"}`}
            >
              ${v}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          {AUTOSAVE_FREQUENCIES.map((f) => (
            <button
              key={f.days}
              type="button"
              onClick={() => setFreq(f.days)}
              aria-pressed={freq === f.days}
              className={`flex-1 rounded-2xl border px-2 py-2.5 text-[15px] ${freq === f.days ? "border-adire-800 bg-adire-50 font-bold text-adire-800" : "border-line bg-white"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="mt-3 space-y-2">
          {room === 0n && <Notice>This goal has reached the beta limit, so there&apos;s nothing left for autosave to add.</Notice>}
          {action.error && <Notice tone="error">{action.error}</Notice>}
          <Button onClick={save} busy={action.busy} disabled={room === 0n}>
            {has ? "Save changes" : `Autosave $${amount} ${freqLabel(freq)}`}
          </Button>
          {editing && (
            <div className="text-center">
              <Button variant="quiet" onClick={() => setEditing(false)}>
                Keep it as it is
              </Button>
            </div>
          )}
        </div>
      </Panel>
    );

  return (
    <Panel className="mt-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-bold">Autosave</p>
          <p className="text-[15px] text-muted">
            {usd(a.amount)} {freqLabel(a.period / 86400)}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[13px] font-bold ${a.active ? "bg-paid-50 text-paid" : "bg-adire-50 text-adire-800"}`}>
          {a.active ? "On" : "Paused"}
        </span>
      </div>
      <div className="mt-3 divide-y divide-line">
        {a.active && (
          <Row label="Next" value={a.nextDueAt <= now ? "Any moment now" : `${relative(a.nextDueAt, now)}, ${dayTime(a.nextDueAt)}`} />
        )}
        <Row label="Approved for" value={`${covered} more ${covered === 1 ? "autosave" : "autosaves"}`} />
      </div>
      <div className="mt-3 space-y-2">
        {waiting && a.active && <Notice tone="warn">Waiting: {waiting.reason}</Notice>}
        {a.active && covered < 2 && room > 0n && (
          <Notice>
            Your autosave approval is nearly used up.{" "}
            <button type="button" onClick={renew} disabled={action.busy} className="font-bold underline">
              Approve {autosaveBudget(a.amount, room) / a.amount} more
            </button>
          </Notice>
        )}
        {action.error && <Notice tone="error">{action.error}</Notice>}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            className="!py-3"
            busy={action.busy}
            onClick={() => action.run([vaultCall(a.active ? "pauseAutosave" : "resumeAutosave", [goal.id])])}
          >
            {a.active ? "Pause" : "Resume"}
          </Button>
          <Button variant="secondary" className="!py-3" disabled={action.busy} onClick={() => setEditing(true)}>
            Change
          </Button>
        </div>
        <div className="text-center">
          <Button variant="quiet" disabled={action.busy} onClick={() => action.run([vaultCall("cancelAutosave", [goal.id])])}>
            Turn off autosave
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function Withdraw({ goal, now }: { goal: GoalView; now: number }) {
  const action = useKoloAction();
  const [confirm, setConfirm] = useState(false);
  const empty = goal.balances.every((b) => b === 0n);
  if (now < goal.unlockTime)
    return (
      <Panel className="mt-4">
        <p className="font-bold">Locked until {dayTime(goal.unlockTime)}</p>
        <p className="mt-1 text-[15px] text-muted">
          You chose to lock this goal. You can withdraw from then; until then you can keep adding to it.
        </p>
      </Panel>
    );
  if (empty) return null;
  return (
    <Panel className="mt-4">
      <p className="font-bold">Withdraw</p>
      <p className="mt-1 text-[15px] text-muted">
        Sends every share in this goal to your Kolo account and closes the goal. Autosave stops.
      </p>
      <div className="mt-3 space-y-2">
        {action.error && <Notice tone="error">{action.error}</Notice>}
        {confirm ? (
          <>
            <Button onClick={() => action.run([vaultCall("withdraw", [goal.id])])} busy={action.busy}>
              Yes, withdraw and close
            </Button>
            <div className="text-center">
              <Button variant="quiet" onClick={() => setConfirm(false)} disabled={action.busy}>
                Keep saving
              </Button>
            </div>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setConfirm(true)}>
            Withdraw stocks
          </Button>
        )}
      </div>
    </Panel>
  );
}
