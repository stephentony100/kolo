"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { usePublicClient } from "wagmi";
import { decodeEventLog, encodeFunctionData } from "viem";
import { koloVaultAbi } from "@kolo/shared";
import { AppShell } from "@/components/AppShell";
import { ActionBar, Button, ButtonLink, Notice, Panel, Row } from "@/components/ui";
import { StockPicker, equalWeights } from "@/components/StockPicker";
import { useKoloAuth } from "@/lib/auth";
import { CONTRACTS } from "@/lib/chain";
import { approveExact, type KoloCall } from "@/lib/calls";
import { day, usd } from "@/lib/format";
import {
  AUTOSAVE_FREQUENCIES,
  TARGET_OPTIONS,
  autosaveBudget,
  capRoom,
  costOfShares,
  goalTitle,
  lockPresets,
  raisedAllowance,
} from "@/lib/goals";
import { useChainNow, useStocks, useUsdcBalance } from "@/hooks/useKolo";
import { useDepositQuote, useVaultAllowance, useVaultLimits } from "@/hooks/useGoals";
import { useKoloAction } from "@/hooks/useKoloAction";

const AMOUNTS = [2, 5, 10];
const toRaw = (usdAmount: number) => BigInt(Math.round(usdAmount * 1e6));

export default function NewGoalPage() {
  const auth = useKoloAuth();
  const router = useRouter();
  const now = useChainNow();
  const client = usePublicClient();
  const { quotes } = useStocks();
  const { data: balance } = useUsdcBalance(auth.address);
  const { data: allowance } = useVaultAllowance(auth.address);
  const limits = useVaultLimits();
  const action = useKoloAction();

  const [picked, setPicked] = useState<number[]>([9]); // NVDA
  const [useTarget, setUseTarget] = useState(true);
  const [target, setTarget] = useState<bigint>(TARGET_OPTIONS[1].shares);
  const [first, setFirst] = useState(5);
  const [useAutosave, setUseAutosave] = useState(true);
  const [autoAmount, setAutoAmount] = useState(5);
  const [freq, setFreq] = useState<number>(7);
  const [useLock, setUseLock] = useState(false);
  const presets = lockPresets(now);
  const [lockIdx, setLockIdx] = useState(0);
  const [review, setReview] = useState(false);

  const weights = useMemo(() => equalWeights(picked.length), [picked]);
  const basket = picked.map((s, i) => ({ stockIdx: s, weightBps: weights[i] }));
  const lead = quotes[picked[0]];
  const tickers = picked.map((i) => quotes[i]?.ticker ?? "");

  const perCap = limits.perCap ?? 50_000_000n;
  const firstRaw = toRaw(first);
  const autoRaw = useAutosave ? toRaw(autoAmount) : 0n;
  const autoBudget = useAutosave ? autosaveBudget(autoRaw, capRoom(perCap, firstRaw)) : 0n;
  const targetCost = useTarget && lead?.price ? costOfShares(target, lead.price, lead.multiplier) : undefined;

  // A first deposit buys right away, so it needs live prices; otherwise the goal is created empty.
  const quote = useDepositQuote(firstRaw > 0n ? basket : undefined, firstRaw);
  const canBuyNow = firstRaw === 0n || quote.data?.ok === true;
  const unlock = useLock ? presets[lockIdx].unlock : 0;

  const valid = picked.length > 0 && firstRaw <= perCap && (firstRaw > 0n || useAutosave || useTarget);
  const needs = (canBuyNow ? firstRaw : 0n) + autoBudget;
  const short = balance !== undefined && canBuyNow && firstRaw > balance;

  async function create() {
    if (!client) return;
    // The new goal's id is goalCount + 1. If someone else creates one first, our follow-up calls revert with
    // NotGoalOwner (the goal belongs to them), so a wrong guess can never touch another person's goal.
    const id = ((await client.readContract({ address: CONTRACTS.vault, abi: koloVaultAbi, functionName: "goalCount" })) as bigint) + 1n;
    const calls: KoloCall[] = [
      {
        to: CONTRACTS.vault,
        data: encodeFunctionData({
          abi: koloVaultAbi,
          functionName: "createGoal",
          args: [picked, weights, useTarget ? target : 0n, unlock],
        }),
      },
    ];
    if (needs > 0n) calls.push(approveExact(CONTRACTS.usdc, CONTRACTS.vault, raisedAllowance(allowance ?? 0n, needs)));
    if (canBuyNow && firstRaw > 0n && quote.data?.ok) {
      calls.push({
        to: CONTRACTS.vault,
        data: encodeFunctionData({ abi: koloVaultAbi, functionName: "deposit", args: [id, firstRaw, quote.data.minOuts] }),
      });
    }
    if (useAutosave) {
      calls.push({
        to: CONTRACTS.vault,
        data: encodeFunctionData({
          abi: koloVaultAbi,
          functionName: "setAutosave",
          // first autosave one period from now when we're also buying today, otherwise as soon as possible
          args: [id, autoRaw, freq * 86400, canBuyNow && firstRaw > 0n ? now + freq * 86400 : now],
        }),
      });
    }
    const receipts = await action.run(calls);
    if (!receipts) return;
    for (const r of receipts) {
      for (const log of r.logs ?? []) {
        if (log.address.toLowerCase() !== CONTRACTS.vault.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: koloVaultAbi, data: log.data, topics: log.topics });
          if (ev.eventName === "GoalCreated") {
            router.push(`/g/${ev.args.id}?created=1`);
            return;
          }
        } catch {}
      }
    }
    router.push("/");
  }

  if (auth.status === "signed-out")
    return (
      <AppShell back="/">
        <p className="mt-10 text-center text-muted">Create an account to start a goal.</p>
        <div className="mt-6">
          <ButtonLink href="/">Create account</ButtonLink>
        </div>
      </AppShell>
    );

  const freqLabel = AUTOSAVE_FREQUENCIES.find((f) => f.days === freq)?.label.toLowerCase();

  if (review)
    return (
      <AppShell back="/goals/new">
        <h1 className="mt-2 text-[32px] font-extrabold">Check your goal</h1>
        <Panel className="mt-5">
          <p className="text-lg font-bold">{goalTitle(tickers, useTarget ? target : 0n)}</p>
          <div className="mt-3 divide-y divide-line">
            <Row label="Buys" value={basket.map((b) => `${b.weightBps / 100}% ${quotes[b.stockIdx]?.ticker}`).join(" / ")} />
            {useTarget && targetCost !== undefined && <Row label="Target costs about" value={usd(targetCost)} />}
            <Row label="Adding now" value={canBuyNow && firstRaw > 0n ? usd(firstRaw) : "Nothing yet"} />
            <Row label="Autosave" value={useAutosave ? `${usd(autoRaw)} ${freqLabel}` : "Off"} />
            <Row label="Locked" value={useLock ? `Until ${day(unlock)}` : "No, withdraw any time"} />
          </div>
        </Panel>
        <div className="mt-4 space-y-3">
          {useAutosave && (
            <Notice>
              Autosave can take at most {usd(autoRaw)} {freqLabel}, and you approve {usd(autoBudget)} in total for it. Pause or
              turn it off any time.
            </Notice>
          )}
          {useLock && (
            <Notice tone="warn">
              <b>You can&apos;t withdraw until {day(unlock)}, even if prices fall.</b> Stocks can go down as well as up.
            </Notice>
          )}
          {!useLock && <Notice tone="warn">Your savings are bought as tokenized stocks. Their value can go down as well as up.</Notice>}
          {action.error && <Notice tone="error">{action.error}</Notice>}
        </div>
        <ActionBar withNav>
          <Button onClick={create} busy={action.busy}>
            {action.state === "pending" ? "Creating goal" : "Create goal"}
          </Button>
        </ActionBar>
      </AppShell>
    );

  return (
    <AppShell back="/">
      <h1 className="mt-2 text-[32px] font-extrabold">Start a goal</h1>
      <p className="mt-2 text-muted">Save on your own, a little at a time, into the stocks you choose.</p>

      <h2 className="mt-6 font-bold">What to buy</h2>
      <p className="text-[14px] text-muted">Pick up to 4. Each deposit is split equally between them.</p>
      <StockPicker quotes={quotes} now={now} picked={picked} onChange={setPicked} />

      <Toggle
        on={useTarget}
        onChange={setUseTarget}
        title={`Aim for a number of ${lead?.ticker ?? ""} shares`}
        hint="Shows your progress toward it. You can keep saving past it."
      />
      {useTarget && lead && (
        <div className="mt-2 rounded-2xl bg-white p-4">
          <div className="flex gap-2">
            {TARGET_OPTIONS.map((o) => (
              <button
                key={o.label}
                type="button"
                onClick={() => setTarget(o.shares)}
                aria-pressed={target === o.shares}
                className={`flex-1 rounded-2xl border py-2.5 font-display text-lg font-bold ${target === o.shares ? "border-adire-800 bg-adire-800 text-white" : "border-line bg-white"}`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {targetCost !== undefined && (
            <p className="mt-3 text-[15px] text-muted">
              {goalTitle([lead.ticker], target)} costs about <b className="text-ink">{usd(targetCost)}</b> at today&apos;s price.
              {targetCost > perCap && ` During the beta a goal holds up to ${usd(perCap, { cents: false })}, so pick a smaller target for now.`}
            </p>
          )}
        </div>
      )}

      <h2 className="mt-8 font-bold">Add now</h2>
      <div className="mt-2 flex gap-2">
        {[0, ...AMOUNTS].map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setFirst(a)}
            aria-pressed={first === a}
            className={`flex-1 rounded-2xl border py-3 font-display text-xl font-bold ${first === a ? "border-adire-800 bg-adire-800 text-white" : "border-line bg-white"}`}
          >
            {a === 0 ? "Later" : `$${a}`}
          </button>
        ))}
      </div>
      {firstRaw > 0n && quote.data && !quote.data.ok && (
        <div className="mt-3">
          <Notice tone="warn">
            {quote.data.reason} You can still create the goal now and add money when buying reopens
            {useAutosave ? ", or let autosave do it" : ""}.
          </Notice>
        </div>
      )}
      {short && (
        <div className="mt-3">
          <Notice tone="warn">
            You have {usd(balance)} USDC. <a href="/deposit" className="font-bold underline">Add USDC</a> first, or choose a smaller amount.
          </Notice>
        </div>
      )}

      <Toggle on={useAutosave} onChange={setUseAutosave} title="Autosave" hint="Kolo buys for you on a schedule, from your USDC." />
      {useAutosave && (
        <div className="mt-2 rounded-2xl bg-white p-4">
          <div className="flex gap-2">
            {AMOUNTS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAutoAmount(a)}
                aria-pressed={autoAmount === a}
                className={`flex-1 rounded-2xl border py-2.5 font-display text-lg font-bold ${autoAmount === a ? "border-adire-800 bg-adire-800 text-white" : "border-line bg-white"}`}
              >
                ${a}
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
        </div>
      )}

      <Toggle on={useLock} onChange={setUseLock} title="Lock it away" hint="Stops you dipping in early. You can't withdraw before the date." />
      {useLock && (
        <div className="mt-2 rounded-2xl bg-white p-4">
          <div className="grid grid-cols-2 gap-2">
            {presets.map((p, i) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setLockIdx(i)}
                aria-pressed={lockIdx === i}
                className={`rounded-2xl border px-3 py-2.5 text-left text-[15px] ${lockIdx === i ? "border-adire-800 bg-adire-50 font-bold text-adire-800" : "border-line bg-white"}`}
              >
                {p.label}
                <span className="block text-[13px] font-normal text-muted">until {day(p.unlock)}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-[14px] text-[#6b4a0c]">
            Stock prices move. If they fall while your goal is locked, you&apos;ll have to wait for the date to withdraw.
          </p>
        </div>
      )}

      <div className="mt-8 space-y-2">
        {firstRaw > perCap && <Notice tone="error">During the beta a goal holds up to {usd(perCap, { cents: false })}.</Notice>}
        <Button disabled={!valid} onClick={() => setReview(true)}>
          Review goal
        </Button>
      </div>
    </AppShell>
  );
}

function Toggle({ on, onChange, title, hint }: { on: boolean; onChange: (v: boolean) => void; title: string; hint: string }) {
  return (
    <label className="mt-6 flex items-start gap-3 rounded-2xl bg-white p-4">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-5 accent-[var(--color-adire-800)]" />
      <span>
        <span className="font-bold">{title}</span>
        <span className="block text-[14px] text-muted">{hint}</span>
      </span>
    </label>
  );
}
