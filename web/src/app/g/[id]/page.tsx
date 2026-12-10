"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useSearchParams } from "next/navigation";
import { encodeFunctionData } from "viem";
import { koloVaultAbi } from "@kolo/shared";
import { AppShell } from "@/components/AppShell";
import { Button, Chip, ListPanel, Notice, Panel, Row, StockMark } from "@/components/ui";
import { CUSTOM, Choice, PresetsOrCustom, usdError } from "@/components/form";
import { LockIcon } from "@/components/shell/icons";
import { useKoloAuth } from "@/lib/auth";
import { CONTRACTS, GAS_SPONSORED } from "@/lib/chain";
import { approveExact, type KoloCall } from "@/lib/calls";
import { day, dayTime, relative, shares, usd, usdAmount, valueUsdc } from "@/lib/format";
import { checkUsd } from "@/lib/amounts";
import {
  AUTOSAVE_FREQUENCIES,
  autosaveBudget,
  autosaveEvery,
  autosaveSentence,
  autosavesCovered,
  capRoom,
  goalTitle,
  raisedAllowance,
  targetProgress,
} from "@/lib/goals";
import { useChainNow, useStocks, useUsdcBalance, useWaitingReason, type StockQuote } from "@/hooks/useKolo";
import { useDepositQuote, useGoal, useVaultAllowance, useVaultLimits, type GoalView } from "@/hooks/useGoals";
import { useKoloAction } from "@/hooks/useKoloAction";

const AMOUNTS = [2, 5, 10].map((a) => ({ value: String(a), label: `$${a}` }));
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
        <Panel className="mt-10 text-center md:mx-auto md:max-w-md">
          <p className="font-semibold">This goal doesn&apos;t exist</p>
        </Panel>
      </AppShell>
    );
  if (!goal)
    return (
      <AppShell back="/">
        <div className="mt-4 space-y-4 md:mt-0">
          <div className="h-16 w-full max-w-md animate-pulse rounded-2xl bg-card" />
          <div className="h-72 animate-pulse rounded-2xl bg-card" />
        </div>
      </AppShell>
    );

  const isOwner = auth.address?.toLowerCase() === goal.owner.toLowerCase();
  const tickers = goal.basket.map((b) => quotes[b.stockIdx]?.ticker ?? "");
  const holdings = goal.basket.map((b, i) => {
    const q = quotes[b.stockIdx];
    return { q, raw: goal.balances[i] ?? 0n, ui: goal.sharesUI[i] ?? 0n, value: q?.price ? valueUsdc(goal.balances[i] ?? 0n, q.price) : 0n };
  });
  const value = holdings.reduce((s, h) => s + h.value, 0n);
  const locked = now < goal.unlockTime;
  const status = goal.closed ? "Finished" : locked ? `Locked until ${day(goal.unlockTime)}` : goal.unlockTime ? "Unlocked" : "Withdraw any time";

  const header = (
    <div>
      <nav aria-label="Breadcrumb" className="mb-2.5 hidden text-[13px] text-faint md:block">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        <span aria-hidden className="px-2">
          /
        </span>
        Goals
      </nav>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className="text-[28px] leading-[1.1] font-semibold tracking-[-0.045em]">{goalTitle(tickers, goal.targetShares)}</h1>
        <Chip>
          {locked && !goal.closed && <LockIcon className="size-3" />}
          {status}
        </Chip>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[14px] text-muted">
        <span className="mr-1">Buys</span>
        {goal.basket.map((b) => (
          <span
            key={b.stockIdx}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-card py-0.5 pr-2.5 pl-1 text-[12px] font-medium text-muted"
          >
            <StockMark ticker={quotes[b.stockIdx]?.ticker ?? "?"} size={16} />
            {b.weightBps / 100}% {quotes[b.stockIdx]?.ticker}
          </span>
        ))}
      </div>
    </div>
  );

  const canAdd = !goal.closed && isOwner;

  // One grid so every panel (and the one Add money form) mounts once. Desktop: main column left, rail right (Add money
  // first). Phone and tablet: both wrappers are `display: contents`, and `order` interleaves them so Add money sits
  // straight under the value card.
  return (
    <AppShell back="/" header={header}>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-6">
          {created && <Notice>Your goal is set up.</Notice>}

          <Panel className="max-xl:order-1 md:p-6">
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <div>
                <p className="text-[13px] text-muted">Worth now</p>
                <p className="mt-1.5 text-[44px] leading-none font-semibold tracking-[-0.055em] tabular md:text-[52px]">{usd(value)}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-[13px] text-muted">You&apos;ve put in</p>
                <p className="mt-1.5 text-[22px] leading-none font-semibold tracking-[-0.035em] tabular">{usd(goal.usdcIn)}</p>
              </div>
            </div>
            <p className="mt-3 text-[13px] text-faint">Stocks can go down as well as up.</p>
            {goal.targetShares > 0n && holdings[0]?.q && <Progress goal={goal} lead={holdings[0].q} />}
          </Panel>

          <ListPanel title="Holdings" aside="Coinbase reference price" className="max-xl:order-3">
            {holdings.map((h, i) => {
              const row = (
                <>
                  <StockMark ticker={h.q?.ticker ?? "?"} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {h.q?.ticker} <span className="font-normal text-muted">{h.q?.name}</span>
                    </p>
                    <p className="font-mono text-[11px] text-faint">{shares(h.raw, h.q?.multiplier)} shares</p>
                  </div>
                  <p className="font-semibold tabular">{usd(h.value)}</p>
                </>
              );
              return h.q ? (
                <Link key={i} href={`/stocks/${h.q.ticker}`} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-bg2">
                  {row}
                </Link>
              ) : (
                <div key={i} className="flex items-center gap-3 px-5 py-3.5">
                  {row}
                </div>
              );
            })}
          </ListPanel>

          {goal.closed ? (
            <Panel className="max-xl:order-4">
              <p className="font-semibold">This goal is finished</p>
              <p className="mt-1 text-muted">Its stocks were sent to your account.</p>
            </Panel>
          ) : isOwner ? (
            <div className="max-xl:order-4">
              <AutosavePanel goal={goal} now={now} tickers={tickers} />
            </div>
          ) : null}
        </div>

        <aside className="contents xl:sticky xl:top-7 xl:flex xl:flex-col xl:gap-4">
          {canAdd && (
            <div className="max-xl:order-2">
              <AddMoney goal={goal} />
            </div>
          )}
          {canAdd && (
            <div className="empty:hidden max-xl:order-5">
              <Withdraw goal={goal} now={now} />
            </div>
          )}
          <p className="px-1 text-[12px] text-faint max-xl:order-6">
            Tokenized stocks issued by Coinbase, valued at the latest reference price. Their value can go down as well as up.
          </p>
        </aside>
      </div>
    </AppShell>
  );
}

function Progress({ goal, lead }: { goal: GoalView; lead: StockQuote }) {
  const have = goal.sharesUI[0] ?? 0n;
  const p = targetProgress(have, goal.targetShares);
  const fmt = (v: bigint) => (Number(v) / 1e8).toLocaleString("en-US", { maximumFractionDigits: 4 });
  return (
    <div className="mt-5 border-t border-line2 pt-5">
      <div className="flex items-baseline justify-between text-[15px]">
        <span className="font-semibold tabular">
          {fmt(have)} of {fmt(goal.targetShares)} {lead.ticker}
        </span>
        <span className="text-muted tabular">{Math.floor(p * 100)}%</span>
      </div>
      <div
        className="mt-2.5 h-2 overflow-hidden rounded-full bg-line2"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(p * 100)}
        aria-label={`Progress toward ${fmt(goal.targetShares)} ${lead.ticker} shares`}
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${p * 100}%` }} />
      </div>
      {p >= 1 && <p className="mt-2.5 text-[15px] font-semibold text-accent">Target reached. You can keep saving past it.</p>}
    </div>
  );
}

function AddMoney({ goal }: { goal: GoalView }) {
  const auth = useKoloAuth();
  const action = useKoloAction();
  const { data: balance } = useUsdcBalance(auth.address);
  const { data: allowance } = useVaultAllowance(auth.address);
  const limits = useVaultLimits();
  const [sel, setSel] = useState("5");
  const [text, setText] = useState("");
  const custom = sel === CUSTOM;
  const room = limits.perCap !== undefined ? capRoom(limits.perCap, goal.usdcIn) : undefined;
  // Presets and typed amounts go through the same parser; a typed one is also checked against balance and room.
  const check = checkUsd(custom ? text : sel, custom ? { balance, cap: room } : {});
  const amt = check.ok ? check.raw : 0n;
  const quote = useDepositQuote(goal.basket, amt);
  // A typed amount says these under its own box.
  const overCap = !custom && room !== undefined && amt > room;
  const short = !custom && balance !== undefined && amt > balance;

  async function add() {
    if (!quote.data?.ok) return;
    // Raise the vault allowance by this deposit only, so any autosave budget is left as it was.
    await action.run([
      approveExact(CONTRACTS.usdc, CONTRACTS.vault, raisedAllowance(allowance ?? 0n, amt)),
      vaultCall("deposit", [goal.id, amt, quote.data.minOuts]),
    ]);
  }

  return (
    <Panel>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] font-semibold tracking-[-0.015em]">Add money</h2>
        {balance !== undefined && <span className="text-[13px] text-faint tabular">{usd(balance)} USDC</span>}
      </div>
      <div className="mt-3">
        <PresetsOrCustom
          label="Amount to add"
          presets={AMOUNTS}
          big
          selected={sel}
          onSelect={setSel}
          text={text}
          onText={setText}
          inputLabel="Amount to add"
          prefix="$"
          placeholder="0.00"
          error={custom ? usdError(check, { balance, perCap: limits.perCap, room }) : undefined}
        />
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
            You have {usd(balance)} USDC. <a href="/deposit" className="font-semibold underline">Add USDC</a>
          </Notice>
        )}
        {action.state === "done" && <Notice>Added. Your shares are in the goal.</Notice>}
        {action.error && <Notice tone="error">{action.error}</Notice>}
        <Button onClick={add} busy={action.busy || quote.isFetching && !quote.data} disabled={!check.ok || !quote.data?.ok || overCap || short}>
          {amt > 0n ? `Buy ${usd(amt)} of stock` : "Buy stock"}
        </Button>
        <p className="text-center text-[12px] text-faint">{GAS_SPONSORED ? "No gas fees. " : ""}One Face ID confirmation.</p>
      </div>
    </Panel>
  );
}

function AutosavePanel({ goal, now, tickers }: { goal: GoalView; now: number; tickers: string[] }) {
  const auth = useKoloAuth();
  const action = useKoloAction();
  const { data: allowance } = useVaultAllowance(auth.address);
  const limits = useVaultLimits();
  const { data: waiting } = useWaitingReason(goal.autosave.active ? `goal:${goal.id}:autosave` : undefined);
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState("5");
  const [text, setText] = useState("");
  const [freq, setFreq] = useState<number>(7);
  const check = checkUsd(sel === CUSTOM ? text : sel, sel === CUSTOM ? { cap: limits.perCap } : {});
  const a = goal.autosave;
  const has = a.amount > 0n;
  const covered = autosavesCovered(allowance ?? 0n, a.amount);
  const room = limits.perCap !== undefined ? capRoom(limits.perCap, goal.usdcIn) : 0n;

  async function save() {
    if (!check.ok) return;
    const amt = check.raw;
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
      <ListPanel title={has ? "Change autosave" : "Autosave"}>
        <div className="p-5">
          <div className="grid gap-2">
            <PresetsOrCustom
              label="Autosave amount"
              presets={AMOUNTS}
              big
              selected={sel}
              onSelect={setSel}
              text={text}
              onText={setText}
              inputLabel="Amount each time"
              prefix="$"
              placeholder="0.00"
              error={sel === CUSTOM ? usdError(check, { perCap: limits.perCap }) : undefined}
            />
            <div role="group" aria-label="How often" className="flex gap-2">
              {AUTOSAVE_FREQUENCIES.map((f) => (
                <Choice key={f.days} on={freq === f.days} onClick={() => setFreq(f.days)}>
                  {f.label}
                </Choice>
              ))}
            </div>
          </div>
          <p className="mt-3 text-[14px] text-muted">{autosaveSentence(check.ok ? usdAmount(check.raw) : undefined, freq, tickers)} Pause any time.</p>
          <div className="mt-4 space-y-2">
            {room === 0n && <Notice>This goal has reached the beta limit, so there&apos;s nothing left for autosave to add.</Notice>}
            {action.error && <Notice tone="error">{action.error}</Notice>}
            <div className="flex flex-col items-center gap-1 md:flex-row-reverse md:justify-start md:gap-3">
              <Button onClick={save} busy={action.busy} disabled={room === 0n || !check.ok} className="md:!w-auto">
                {has ? "Save changes" : check.ok ? `Autosave ${usdAmount(check.raw)} ${autosaveEvery(freq)}` : "Turn on autosave"}
              </Button>
              {editing && (
                <Button variant="quiet" onClick={() => setEditing(false)}>
                  Keep it as it is
                </Button>
              )}
            </div>
          </div>
        </div>
      </ListPanel>
    );

  return (
    <ListPanel title="Autosave" aside={<Chip tone={a.active ? "accent" : "neutral"}>{a.active ? "On" : "Paused"}</Chip>}>
      <div className="p-5">
        <p className="text-[24px] leading-none font-semibold tracking-[-0.04em] tabular">
          {usdAmount(a.amount)} <span className="text-[15px] font-normal tracking-normal text-muted">{autosaveEvery(a.period / 86400)}</span>
        </p>
        <div className="mt-3 divide-y divide-line2">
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
              <button type="button" onClick={renew} disabled={action.busy} className="font-semibold underline">
                Approve {autosaveBudget(a.amount, room) / a.amount} more
              </button>
            </Notice>
          )}
          {action.error && <Notice tone="error">{action.error}</Notice>}
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="grid grid-cols-2 gap-2 md:flex">
              <Button
                variant="secondary"
                size="md"
                className="!py-3 md:!py-2"
                busy={action.busy}
                onClick={() => action.run([vaultCall(a.active ? "pauseAutosave" : "resumeAutosave", [goal.id])])}
              >
                {a.active ? "Pause" : "Resume"}
              </Button>
              <Button variant="secondary" size="md" className="!py-3 md:!py-2" disabled={action.busy} onClick={() => setEditing(true)}>
                Change
              </Button>
            </div>
            <div className="text-center md:ml-auto">
              <Button variant="quiet" disabled={action.busy} onClick={() => action.run([vaultCall("cancelAutosave", [goal.id])])}>
                Turn off autosave
              </Button>
            </div>
          </div>
        </div>
      </div>
    </ListPanel>
  );
}

function Withdraw({ goal, now }: { goal: GoalView; now: number }) {
  const action = useKoloAction();
  const [confirm, setConfirm] = useState(false);
  const empty = goal.balances.every((b) => b === 0n);
  if (now < goal.unlockTime)
    return (
      <Panel>
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
            <LockIcon className="size-4" />
          </span>
          <p className="font-semibold">Locked until {dayTime(goal.unlockTime)}</p>
        </div>
        <p className="mt-3 text-[14px] text-muted">
          You chose to lock this goal. You can withdraw from then; until then you can keep adding to it.
        </p>
      </Panel>
    );
  if (empty) return null;
  return (
    <Panel>
      <h2 className="text-[16px] font-semibold tracking-[-0.015em]">Withdraw</h2>
      <p className="mt-1 text-[14px] text-muted">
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
