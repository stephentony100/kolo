"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { usePublicClient } from "wagmi";
import { decodeEventLog, encodeFunctionData } from "viem";
import { koloVaultAbi } from "@kolo/shared";
import { AppShell, PageHeader } from "@/components/AppShell";
import { ActionBar, Button, ButtonLink, Eyebrow, ListPanel, Notice, Panel, Row, StockMark } from "@/components/ui";
import { Choice, FormSection, SwitchSection } from "@/components/form";
import { LockIcon } from "@/components/shell/icons";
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
        <Panel className="mt-10 text-center md:mx-auto md:max-w-md">
          <p className="text-muted">Create an account to start a goal.</p>
          <div className="mt-5">
            <ButtonLink href="/">Create account</ButtonLink>
          </div>
        </Panel>
      </AppShell>
    );

  const freqLabel = AUTOSAVE_FREQUENCIES.find((f) => f.days === freq)?.label.toLowerCase();
  // For the preview only: when the first autosave runs (the same rule `create` passes to setAutosave).
  const firstAutosave = canBuyNow && firstRaw > 0n ? now + freq * 86400 : now;
  const autosaveDates = [0, 1, 2].map((k) => firstAutosave + k * freq * 86400);

  // The goal as it stands: what it buys, what the target costs, the autosave schedule and the lock date. On the review
  // step (withRows = false) everything the summary on the left already says is dropped: target cost, adding now,
  // autosave and lock. Only the goal's name and the upcoming autosave dates remain.
  const preview = (withRows: boolean) => (
    <section aria-label="Goal preview" className="overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--k-shadow)]">
      <div className={`p-5 ${withRows || useAutosave ? "border-b border-line2" : ""}`}>
        <Eyebrow>Your goal</Eyebrow>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex -space-x-1.5">
            {tickers.slice(0, 4).map((t, i) => (
              <StockMark key={`${t}-${i}`} ticker={t} size={30} />
            ))}
          </span>
          <p className="min-w-0 text-[17px] leading-snug font-semibold tracking-[-0.02em]">{goalTitle(tickers, useTarget ? target : 0n)}</p>
        </div>
        {withRows && useTarget && targetCost !== undefined && (
          <div className="mt-5">
            <p className="text-[13px] text-muted">Target costs about</p>
            <p className="mt-0.5 text-[34px] leading-none font-semibold tracking-[-0.05em] tabular">{usd(targetCost)}</p>
            <p className="mt-1.5 text-[12px] text-faint">at today&apos;s price</p>
          </div>
        )}
      </div>
      {(withRows || useAutosave) && (
        <div className="divide-y divide-line2 px-5 py-1.5">
          {withRows && <Row label="Adding now" value={canBuyNow && firstRaw > 0n ? usd(firstRaw) : "Nothing yet"} />}
          {withRows && <Row label="Autosave" value={useAutosave ? `${usd(autoRaw)} ${freqLabel}` : "Off"} />}
          {useAutosave && (
            <div className="py-3">
              <p className="text-[13px] text-muted">Next autosaves</p>
              <ol className="mt-2 flex flex-wrap gap-1.5">
                {autosaveDates.map((t, k) => (
                  <li key={t} className="rounded-full border border-line bg-bg2 px-2.5 py-0.5 text-[12px] font-medium tabular text-ink">
                    {k === 0 && t <= now ? "Today" : day(t)}
                  </li>
                ))}
                <li className="px-1 py-0.5 text-[12px] text-faint">and on</li>
              </ol>
            </div>
          )}
          {withRows && (
            <div className="flex items-baseline justify-between gap-4 py-2">
              <span className="text-muted">Locked</span>
              <span className="inline-flex items-center gap-1.5 text-right font-semibold">
                {useLock && <LockIcon className="size-3.5 self-center" />}
                {useLock ? `Until ${day(unlock)}` : "No, withdraw any time"}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );

  if (review)
    return (
      <AppShell
        back="/goals/new"
        header={
          <PageHeader
            eyebrow="New goal"
            title="Check your goal"
            actions={
              <Button variant="secondary" size="md" onClick={() => setReview(false)} disabled={action.busy}>
                Edit
              </Button>
            }
          />
        }
      >
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            <ListPanel title={goalTitle(tickers, useTarget ? target : 0n)}>
              <div className="px-5 py-2">
                <Row label="Buys" value={basket.map((b) => `${b.weightBps / 100}% ${quotes[b.stockIdx]?.ticker}`).join(" / ")} />
                {useTarget && targetCost !== undefined && <Row label="Target costs about" value={usd(targetCost)} />}
                <Row label="Adding now" value={canBuyNow && firstRaw > 0n ? usd(firstRaw) : "Nothing yet"} />
                <Row label="Autosave" value={useAutosave ? `${usd(autoRaw)} ${freqLabel}` : "Off"} />
                <Row label="Locked" value={useLock ? `Until ${day(unlock)}` : "No, withdraw any time"} />
              </div>
            </ListPanel>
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
          </div>
          <aside className="flex flex-col gap-4 xl:sticky xl:top-8">
            <div className="hidden xl:block">{preview(false)}</div>
            {action.error && <Notice tone="error">{action.error}</Notice>}
            <ActionBar withNav>
              <Button onClick={create} busy={action.busy}>
                {action.state === "pending" ? "Creating goal" : "Create goal"}
              </Button>
            </ActionBar>
          </aside>
        </div>
      </AppShell>
    );

  return (
    <AppShell
      back="/"
      header={
        <PageHeader eyebrow="New goal" title="Start a goal">
          <p className="mt-2 text-muted">Save on your own, a little at a time, into the stocks you choose.</p>
        </PageHeader>
      }
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start xl:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          <FormSection title="What to buy" hint="Pick up to 4. Each deposit is split equally between them.">
            <StockPicker quotes={quotes} now={now} picked={picked} onChange={setPicked} />
          </FormSection>

          <SwitchSection
            on={useTarget}
            onChange={setUseTarget}
            title={`Aim for a number of ${lead?.ticker ?? ""} shares`}
            hint="Shows your progress toward it. You can keep saving past it."
          >
            {lead && (
              <>
                <div className="flex gap-2">
                  {TARGET_OPTIONS.map((o) => (
                    <Choice key={o.label} big on={target === o.shares} onClick={() => setTarget(o.shares)}>
                      {o.label}
                    </Choice>
                  ))}
                </div>
                {targetCost !== undefined && (
                  <p className="mt-3 text-[15px] text-muted">
                    {goalTitle([lead.ticker], target)} costs about <b className="font-semibold text-ink tabular">{usd(targetCost)}</b> at today&apos;s price.
                    {targetCost > perCap && ` During the beta a goal holds up to ${usd(perCap, { cents: false })}, so pick a smaller target for now.`}
                  </p>
                )}
              </>
            )}
          </SwitchSection>

          <FormSection title="Add now">
            <div className="flex gap-2">
              {[0, ...AMOUNTS].map((a) => (
                <Choice key={a} big on={first === a} onClick={() => setFirst(a)}>
                  {a === 0 ? "Later" : `$${a}`}
                </Choice>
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
                  You have {usd(balance)} USDC. <a href="/deposit" className="font-semibold underline">Add USDC</a> first, or choose a smaller amount.
                </Notice>
              </div>
            )}
          </FormSection>

          <SwitchSection on={useAutosave} onChange={setUseAutosave} title="Autosave" hint="Kolo buys for you on a schedule, from your USDC.">
            <div className="flex gap-2">
              {AMOUNTS.map((a) => (
                <Choice key={a} big on={autoAmount === a} onClick={() => setAutoAmount(a)}>
                  ${a}
                </Choice>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              {AUTOSAVE_FREQUENCIES.map((f) => (
                <Choice key={f.days} on={freq === f.days} onClick={() => setFreq(f.days)}>
                  {f.label}
                </Choice>
              ))}
            </div>
          </SwitchSection>

          <SwitchSection on={useLock} onChange={setUseLock} title="Lock it away" hint="Stops you dipping in early. You can't withdraw before the date.">
            <div className="grid grid-cols-2 gap-2">
              {presets.map((p, i) => (
                <Choice key={p.label} on={lockIdx === i} onClick={() => setLockIdx(i)} className="px-3 text-left">
                  {p.label}
                  <span className="block text-[13px] font-normal text-muted">until {day(p.unlock)}</span>
                </Choice>
              ))}
            </div>
            <div className="mt-3">
              <Notice tone="warn">
                Stock prices move. If they fall while your goal is locked, you&apos;ll have to wait for the date to withdraw.
              </Notice>
            </div>
          </SwitchSection>
        </div>

        {/* Phone and tablet: the preview follows the form and the button floats above the tab bar. Desktop: both sit in a sticky column. */}
        <aside className="contents xl:sticky xl:top-8 xl:flex xl:flex-col xl:gap-4">
          <div className="mt-2 xl:mt-0">{preview(true)}</div>
          <div className="sticky bottom-24 space-y-2 rounded-xl bg-bg xl:static xl:bg-transparent">
            {firstRaw > perCap && <Notice tone="error">During the beta a goal holds up to {usd(perCap, { cents: false })}.</Notice>}
            <Button disabled={!valid} onClick={() => setReview(true)}>
              Review goal
            </Button>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
