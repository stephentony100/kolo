"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { decodeEventLog, encodeFunctionData } from "viem";
import { koloCirclesAbi } from "@kolo/shared";
import { AppShell, PageHeader } from "@/components/AppShell";
import { ActionBar, Button, ButtonLink, Eyebrow, ListPanel, Notice, Panel, Row } from "@/components/ui";
import { Choice, FormSection, Switch, inputClass } from "@/components/form";
import { StockPicker, equalWeights } from "@/components/StockPicker";
import { InviteSky } from "@/app/c/[id]/parts/OpenCircle";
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
        <Panel className="mt-10 text-center md:mx-auto md:max-w-md">
          <p className="text-muted">Create an account to start a circle.</p>
          <div className="mt-5">
            <ButtonLink href="/">Create account</ButtonLink>
          </div>
        </Panel>
      </AppShell>
    );

  const stockLabel = picked
    .map((i, k) => `${(weights[k] / 100).toFixed(weights[k] % 100 ? 1 : 0)}% ${quotes[i]?.ticker}`)
    .join(" / ");

  // What friends will see when they open the invite link, built from the form as it stands.
  const preview = (
    <section aria-label="Invite preview">
      <Eyebrow className="mb-2.5 px-1">What friends will see</Eyebrow>
      <InviteSky
        compact
        className="min-h-[300px]"
        name={name.trim() || "Your circle"}
        organizer={auth.address}
        period={freq * 86400}
        contribution={contributionRaw}
        pot={BigInt(Math.round(pot * 1e6))}
        joined={joins ? 1 : 0}
        maxMembers={memberCount}
        basket={picked.map((i, k) => ({ stockIdx: i, ticker: quotes[i]?.ticker, weightBps: weights[k] }))}
      />
      <p className="mt-2.5 px-1 text-[13px] text-muted">
        They open your link, see this, and join in two taps. Payouts are tokenized stocks issued by Coinbase.
      </p>
    </section>
  );

  if (review)
    return (
      <AppShell
        back="/circles/new"
        header={
          <PageHeader
            eyebrow="New circle"
            title="Check your circle"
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
            <ListPanel title={name.trim()}>
              <div className="px-5 py-2">
                <Row label="Each person puts in" value={`${usd(contributionRaw)} ${FREQUENCIES.find((f) => f.days === freq)?.label.toLowerCase()}`} />
                <Row label="Members" value={memberCount} />
                <Row label="Each pot" value={usd(BigInt(Math.round(pot * 1e6)))} />
                <Row label="The pot buys" value={stockLabel} />
                <Row label="Security deposit" value={usd(depositRaw)} />
                <Row label="Rounds" value={`${memberCount}, one payout each`} />
              </div>
            </ListPanel>
            <Notice>
              Everyone pays a {usd(depositRaw)} deposit when they join. It covers a missed payment and comes back when
              the circle ends.
            </Notice>
            <Notice tone="warn">Payouts are bought as tokenized stocks. Their value can go down as well as up.</Notice>
            <Notice>
              You set the payout order before starting. People paid early are trusted most: if they stop paying
              afterwards, only their deposit covers it. Invite people you know.
            </Notice>
          </div>
          <aside className="flex flex-col gap-4 xl:sticky xl:top-8">
            <div className="hidden xl:block">{preview}</div>
            {joins && depositRaw > 0n && balance !== undefined && balance < depositRaw && (
              <Notice tone="error">
                You need {usd(depositRaw)} USDC for your own deposit. <a href="/deposit" className="underline">Add USDC</a>
              </Notice>
            )}
            {action.error && <Notice tone="error">{action.error}</Notice>}
            <ActionBar withNav>
              <Button onClick={create} busy={action.busy}>
                {action.state === "pending" ? "Creating circle" : "Create circle"}
              </Button>
            </ActionBar>
          </aside>
        </div>
      </AppShell>
    );

  return (
    <AppShell back="/" header={<PageHeader eyebrow="New circle" title="Start a circle" />}>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start xl:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          <FormSection title="Name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={48}
              placeholder="e.g. Office ajo, Lekki girls"
              aria-label="Name"
              className={inputClass}
            />
          </FormSection>

          <FormSection title="Each person puts in">
            <fieldset>
              <legend className="sr-only">Amount</legend>
              <div className="flex gap-2">
                {AMOUNTS.map((a) => (
                  <Choice
                    key={a}
                    big
                    on={!custom && amount === a}
                    onClick={() => {
                      setAmount(a);
                      setCustom("");
                    }}
                  >
                    ${a}
                  </Choice>
                ))}
                <input
                  inputMode="decimal"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value.replace(/[^0-9.]/g, ""))}
                  placeholder="Other"
                  aria-label="Other amount in USD"
                  className={`min-h-12 w-24 rounded-xl border px-3 text-center text-[17px] font-semibold tabular outline-none transition-colors placeholder:font-normal placeholder:text-faint focus:border-accent ${
                    custom ? "border-accent bg-accent-soft text-accent" : "border-line bg-card"
                  }`}
                />
              </div>
            </fieldset>
            <fieldset className="mt-2">
              <legend className="sr-only">How often</legend>
              <div className="flex gap-2">
                {FREQUENCIES.map((f) => (
                  <Choice key={f.days} on={freq === f.days} onClick={() => setFreq(f.days)}>
                    {f.label}
                  </Choice>
                ))}
              </div>
            </fieldset>
          </FormSection>

          <FormSection title="Members" hint={`Including you. Up to ${Math.max(maxMembers, 2)} at this amount.`}>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Fewer members"
                  onClick={() => setMembers(Math.max(2, memberCount - 1))}
                  className="grid size-11 place-items-center rounded-full border border-line bg-card text-xl font-semibold text-ink transition-colors hover:bg-bg2"
                >
                  −
                </button>
                <span className="w-8 text-center text-[28px] font-semibold tracking-[-0.04em] tabular" aria-live="polite">
                  {memberCount}
                </span>
                <button
                  type="button"
                  aria-label="More members"
                  onClick={() => setMembers(Math.min(maxMembers, memberCount + 1))}
                  className="grid size-11 place-items-center rounded-full border border-line bg-card text-xl font-semibold text-ink transition-colors hover:bg-bg2"
                >
                  +
                </button>
              </div>
              <p className="text-right text-[13px] text-muted">
                Each pot
                <b className="block text-[18px] font-semibold tracking-[-0.02em] text-ink tabular">{usd(BigInt(Math.round(pot * 1e6)))}</b>
              </p>
            </div>
            <div className="mt-5 border-t border-line2 pt-4">
              <p className="font-semibold">Security deposit: {usd(BigInt(Math.round(contribution * 1e6)))} each</p>
              <p className="mt-0.5 text-[14px] text-muted">
                Everyone pays one contribution when they join. It covers a missed round and comes back at the end.
              </p>
            </div>
            <div className="mt-4 border-t border-line2 pt-4">
              <Switch on={joins} onChange={setJoins} title="I'm saving in this circle too" hint="Leave on unless you're only organizing." />
            </div>
          </FormSection>

          <FormSection title="What the pot buys" hint="Pick up to 4. The pot is split equally between them.">
            <StockPicker quotes={quotes} now={now} picked={picked} onChange={setPicked} />
          </FormSection>
        </div>

        {/* Phone and tablet: the preview follows the form and the button floats above the tab bar (`contents` lets it
            stick across the whole form). Desktop: preview and button share a sticky column. */}
        <aside className="contents xl:sticky xl:top-8 xl:flex xl:flex-col xl:gap-4">
          <div className="mt-2 xl:mt-0">{preview}</div>
          <div className="sticky bottom-24 space-y-2 rounded-xl bg-bg xl:static xl:bg-transparent">
            {!fits && <Notice tone="error">During the beta, circles are limited to $50 in total. Lower the amount.</Notice>}
            <Button disabled={!valid} onClick={() => setReview(true)}>
              Review circle
            </Button>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
