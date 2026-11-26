"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { decodeEventLog, encodeFunctionData } from "viem";
import { koloCirclesAbi } from "@kolo/shared";
import { AppShell } from "@/components/AppShell";
import { ActionBar, Button, ButtonLink, Notice, Panel, Row } from "@/components/ui";
import { StockPicker, equalWeights } from "@/components/StockPicker";
import { useKoloAuth } from "@/lib/auth";
import { CONTRACTS } from "@/lib/chain";
import { approveExact, type KoloCall } from "@/lib/calls";
import { usd } from "@/lib/format";
import { useChainNow, useStocks, useUsdcBalance } from "@/hooks/useKolo";
import { useKoloAction } from "@/hooks/useKoloAction";

const PER_CIRCLE_CAP = 50; // USD, mirrors the contract's launch cap
const FREQUENCIES = [
  { days: 7, label: "Every week" },
  { days: 14, label: "Every 2 weeks" },
  { days: 28, label: "Every 4 weeks" },
];
const AMOUNTS = [2, 5, 10];

export default function NewCirclePage() {
  const auth = useKoloAuth();
  const router = useRouter();
  const now = useChainNow();
  const { quotes } = useStocks();
  const { data: balance } = useUsdcBalance(auth.address);
  const action = useKoloAction();

  const [name, setName] = useState("");
  const [amount, setAmount] = useState(5);
  const [custom, setCustom] = useState("");
  const [freq, setFreq] = useState(7);
  const [members, setMembers] = useState(4);
  const [joins, setJoins] = useState(true);
  const [picked, setPicked] = useState<number[]>([9, 0]); // NVDA, AAPL
  const [review, setReview] = useState(false);

  const contribution = custom ? Math.floor(Number(custom) * 100) / 100 : amount;
  const depositRounds = 1; // every member puts down one contribution as a security deposit
  const perMember = contribution * (1 + depositRounds);
  const maxMembers = Math.min(10, Math.floor(PER_CIRCLE_CAP / Math.max(perMember, 0.01)));
  const memberCount = Math.min(members, Math.max(maxMembers, 2));
  const fits = maxMembers >= 2 && contribution >= 1;
  const pot = contribution * memberCount;

  const weights = useMemo(() => equalWeights(picked.length), [picked]);

  const contributionRaw = BigInt(Math.round(contribution * 1e6));
  const depositRaw = contributionRaw * BigInt(depositRounds);
  const valid = name.trim().length > 0 && new TextEncoder().encode(name.trim()).length <= 48 && fits && picked.length > 0;

  async function create() {
    const calls: KoloCall[] = [];
    if (joins && depositRaw > 0n) calls.push(approveExact(CONTRACTS.usdc, CONTRACTS.circles, depositRaw));
    calls.push({
      to: CONTRACTS.circles,
      data: encodeFunctionData({
        abi: koloCirclesAbi,
        functionName: "createCircle",
        args: [
          {
            contribution: contributionRaw,
            period: freq * 86400,
            maxMembers: memberCount,
            depositRounds,
            stockIdx: picked,
            weightsBps: weights,
            organizerJoins: joins,
            name: name.trim(),
          },
        ],
      }),
    });
    const receipts = await action.run(calls);
    if (!receipts) return;
    for (const r of receipts) {
      for (const log of r.logs ?? []) {
        if (log.address.toLowerCase() !== CONTRACTS.circles.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: koloCirclesAbi, data: log.data, topics: log.topics });
          if (ev.eventName === "CircleCreated") {
            router.push(`/c/${ev.args.id}?created=1`);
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
        <p className="mt-10 text-center text-muted">Create an account to start a circle.</p>
        <div className="mt-6">
          <ButtonLink href="/">Create account</ButtonLink>
        </div>
      </AppShell>
    );

  const stockLabel = picked
    .map((i, k) => `${(weights[k] / 100).toFixed(weights[k] % 100 ? 1 : 0)}% ${quotes[i]?.ticker}`)
    .join(" / ");

  if (review)
    return (
      <AppShell back="/circles/new">
        <h1 className="mt-2 text-[32px] font-extrabold">Check your circle</h1>
        <Panel className="mt-5">
          <p className="text-lg font-bold">{name.trim()}</p>
          <div className="mt-3 divide-y divide-line">
            <Row label="Each person puts in" value={`${usd(contributionRaw)} ${FREQUENCIES.find((f) => f.days === freq)?.label.toLowerCase()}`} />
            <Row label="Members" value={memberCount} />
            <Row label="Each pot" value={usd(BigInt(Math.round(pot * 1e6)))} />
            <Row label="The pot buys" value={stockLabel} />
            <Row label="Security deposit" value={usd(depositRaw)} />
            <Row label="Rounds" value={`${memberCount}, one payout each`} />
          </div>
        </Panel>
        <div className="mt-4 space-y-3">
          <Notice>
            Everyone pays a {usd(depositRaw)} deposit when they join. It covers a missed payment and comes back when
            the circle ends.
          </Notice>
          <Notice tone="warn">Payouts are bought as tokenized stocks. Their value can go down as well as up.</Notice>
          <Notice>
            You set the payout order before starting. People paid early are trusted most: if they stop paying
            afterwards, only their deposit covers it. Invite people you know.
          </Notice>
          {joins && depositRaw > 0n && balance !== undefined && balance < depositRaw && (
            <Notice tone="error">
              You need {usd(depositRaw)} USDC for your own deposit. <a href="/deposit" className="underline">Add USDC</a>
            </Notice>
          )}
          {action.error && <Notice tone="error">{action.error}</Notice>}
        </div>
        <ActionBar withNav>
          <Button onClick={create} busy={action.busy}>
            {action.state === "pending" ? "Creating circle" : "Create circle"}
          </Button>
        </ActionBar>
      </AppShell>
    );

  return (
    <AppShell back="/">
      <h1 className="mt-2 text-[32px] font-extrabold">Start a circle</h1>

      <label className="mt-6 block">
        <span className="font-bold">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={48}
          placeholder="e.g. Office ajo, Lekki girls"
          className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3.5 outline-none focus:border-adire-300"
        />
      </label>

      <fieldset className="mt-6">
        <legend className="font-bold">Each person puts in</legend>
        <div className="mt-2 flex gap-2">
          {AMOUNTS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => {
                setAmount(a);
                setCustom("");
              }}
              aria-pressed={!custom && amount === a}
              className={`flex-1 rounded-2xl border py-3 font-display text-xl font-bold ${!custom && amount === a ? "border-adire-800 bg-adire-800 text-white" : "border-line bg-white"}`}
            >
              ${a}
            </button>
          ))}
          <input
            inputMode="decimal"
            value={custom}
            onChange={(e) => setCustom(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="Other"
            aria-label="Other amount in USD"
            className={`w-24 rounded-2xl border bg-white px-3 text-center font-bold outline-none ${custom ? "border-adire-800" : "border-line"}`}
          />
        </div>
        <div className="mt-3 flex gap-2">
          {FREQUENCIES.map((f) => (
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
      </fieldset>

      <div className="mt-6 flex items-center justify-between rounded-2xl bg-white p-4">
        <div>
          <p className="font-bold">Members</p>
          <p className="text-[14px] text-muted">Including you. Up to {Math.max(maxMembers, 2)} at this amount.</p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Fewer members" onClick={() => setMembers(Math.max(2, memberCount - 1))} className="size-10 rounded-full bg-adire-50 text-xl font-bold text-adire-800">
            −
          </button>
          <span className="w-6 text-center font-display text-2xl font-bold tabular">{memberCount}</span>
          <button type="button" aria-label="More members" onClick={() => setMembers(Math.min(maxMembers, memberCount + 1))} className="size-10 rounded-full bg-adire-50 text-xl font-bold text-adire-800">
            +
          </button>
        </div>
      </div>

      <div className="mt-3 rounded-2xl bg-white p-4">
        <p className="font-bold">Security deposit: {usd(BigInt(Math.round(contribution * 1e6)))} each</p>
        <p className="text-[14px] text-muted">
          Everyone pays one contribution when they join. It covers a missed round and comes back at the end.
        </p>
      </div>
      <label className="mt-3 flex items-start gap-3 rounded-2xl bg-white p-4">
        <input type="checkbox" checked={joins} onChange={(e) => setJoins(e.target.checked)} className="mt-1 size-5 accent-[var(--color-adire-800)]" />
        <span>
          <span className="font-bold">I&apos;m saving in this circle too</span>
          <span className="block text-[14px] text-muted">Leave on unless you&apos;re only organizing.</span>
        </span>
      </label>

      <h2 className="mt-8 font-bold">What the pot buys</h2>
      <p className="text-[14px] text-muted">Pick up to 4. The pot is split equally between them.</p>
      <StockPicker quotes={quotes} now={now} picked={picked} onChange={setPicked} />

      <div className="sticky bottom-24 mt-6 space-y-2">
        {!fits && <Notice tone="error">During the beta, circles are limited to $50 in total. Lower the amount.</Notice>}
        <Button disabled={!valid} onClick={() => setReview(true)}>
          Review circle
        </Button>
      </div>
    </AppShell>
  );
}
