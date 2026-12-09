"use client";

import { encodeFunctionData, type Address } from "viem";
import { koloCirclesAbi } from "@kolo/shared";
import { Button, Eyebrow, Notice, Panel } from "@/components/ui";
import { openRound } from "@/lib/circles";
import { CONTRACTS, GAS_SPONSORED } from "@/lib/chain";
import { approveExact } from "@/lib/calls";
import { day, dayTime, relative, usd } from "@/lib/format";
import { STATUS, useChainNow, useUsdcBalance, useWaitingReason, type CircleView, type MemberState } from "@/hooks/useKolo";
import { useKoloAction } from "@/hooks/useKoloAction";
import { GRACE, memberLabel, same, type Detail } from "./shared";

/**
 * The circle's "do this now" card. Members with a round to pay get the gold pay card (one Pay per unpaid round,
 * oldest first); otherwise it shows this round's pot. All the round notices (behind, low balance, paid up, payout
 * waiting) sit under it.
 */
export function PayCard({ circle, detail, me, myState }: { circle: CircleView; detail: Detail; me?: Address; myState?: MemberState }) {
  const now = useChainNow();
  const action = useKoloAction();
  const { data: balance } = useUsdcBalance(me);
  const current = Math.min(circle.nextRound, circle.rounds - 1);
  const allDone = circle.nextRound >= circle.rounds;
  const round = detail.rounds[current];
  const recipient = circle.order[current];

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

  const member = Boolean(myState?.isMember);
  const tooLow = balance !== undefined && balance < circle.contribution;
  const paidCount = (r: number) => circle.members.filter((m) => ((detail.members.get(m)?.paidMask ?? 0) & (1 << r)) !== 0).length;
  const lateness = (r: number) => {
    const dl = detail.rounds[r]?.deadline;
    if (!dl) return { late: false, text: "" };
    const late = now > dl;
    return {
      late,
      text: late
        ? now < dl + GRACE
          ? `Late. Pay by ${dayTime(dl + GRACE)} to avoid a missed payment`
          : "Missed. Paying now catches you up"
        : `Due ${relative(dl, now)}, ${day(dl)}`,
    };
  };

  return (
    <div className="flex flex-col gap-3">
      {member && myState!.owed > 0 && (
        <Notice tone="error">
          You&apos;re behind on {myState!.owed} {myState!.owed === 1 ? "round" : "rounds"}. Your payout is held in stock
          until you catch up, then it&apos;s sent to you straight away.
        </Notice>
      )}

      {member && unpaid.length > 0 ? (
        <section className="rounded-2xl border border-gold-line bg-gold-50 p-5">
          {unpaid.map((r, k) => {
            const s = lateness(r);
            if (k === 0)
              return (
                <div key={r}>
                  <Eyebrow className="!text-gold-ink">{s.late ? `Round ${r + 1}` : `Round ${r + 1} · ${s.text}`}</Eyebrow>
                  <p className="mt-1.5 text-[34px] leading-none font-semibold tracking-[-0.05em] tabular">{usd(circle.contribution)}</p>
                  <p className="mt-2 text-[13px] text-muted">
                    {paidCount(r)} of {circle.members.length} have paid
                    {r === current && round && round.pending > 0n ? ` · pot so far ${usd(round.pending)}` : ""}
                  </p>
                  {s.late && <p className="mt-1 text-[14px] font-medium text-missed">{s.text}</p>}
                  <Button onClick={() => pay(r)} busy={action.busy} disabled={tooLow} className="mt-4">
                    Pay {usd(circle.contribution)}
                  </Button>
                </div>
              );
            return (
              <div key={r} className="mt-3.5 flex items-center gap-3 border-t border-gold-line pt-3.5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    Round {r + 1}: {usd(circle.contribution)}
                  </p>
                  <p className={`text-[13px] ${s.late ? "text-missed" : "text-muted"}`}>{s.text}</p>
                </div>
                <Button size="md" onClick={() => pay(r)} busy={action.busy} disabled={tooLow}>
                  Pay
                </Button>
              </div>
            );
          })}
          {(balance !== undefined || GAS_SPONSORED) && (
            <p className="mt-2.5 text-center text-[12px] text-faint">
              {[balance !== undefined && `You have ${usd(balance)} USDC.`, GAS_SPONSORED && "No gas fees."].filter(Boolean).join(" ")}
            </p>
          )}
        </section>
      ) : allDone ? (
        <Panel>
          <Eyebrow>Round {circle.rounds} of {circle.rounds}</Eyebrow>
          <p className="mt-1.5 text-[24px] font-semibold tracking-[-0.04em]">All paid out</p>
          <p className="mt-0.5 text-[14px] text-muted">Deposits return when the circle closes</p>
        </Panel>
      ) : same(recipient, me) ? (
        <section className="rounded-2xl border border-gold-line bg-gold-50 p-5">
          <Eyebrow className="!text-gold-ink">
            Round {current + 1} of {circle.rounds} · {round?.deadline ? `pays out ${dayTime(round.deadline)}` : ""}
          </Eyebrow>
          <p className="mt-1.5 text-[34px] leading-none font-semibold tracking-[-0.05em] tabular">{usd(round?.pending ?? 0n)}</p>
          <p className="mt-2 text-[14px] text-muted">in the pot for you · {paidCount(current)} of {circle.members.length} have paid</p>
        </section>
      ) : (
        <Panel>
          <Eyebrow>
            Round {current + 1} of {circle.rounds} · {round?.deadline ? `due ${dayTime(round.deadline)}` : ""}
          </Eyebrow>
          <p className="mt-1.5 text-[34px] leading-none font-semibold tracking-[-0.05em] tabular">{usd(round?.pending ?? 0n)}</p>
          <p className="mt-2 text-[14px] text-muted">
            in the pot for {recipient ? memberLabel(recipient, me) : `#${current + 1}`} · {paidCount(current)} of {circle.members.length} have paid
          </p>
        </Panel>
      )}

      {member && (
        <>
          {unpaid.length > 0 && tooLow && (
            <Notice tone="warn">
              You have {usd(balance)} USDC. <a href="/deposit" className="font-semibold underline">Add USDC</a> to pay.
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
        </>
      )}
    </div>
  );
}

/** What the member's security deposit is for, and what's left of it. */
export function DepositCard({ circle, myState }: { circle: CircleView; myState?: MemberState }) {
  if (!myState?.isMember || (circle.status !== STATUS.OPEN && circle.status !== STATUS.ACTIVE)) return null;
  const full = circle.contribution * BigInt(circle.depositRounds);
  const left = circle.status === STATUS.OPEN ? full : myState.deposit;
  if (full === 0n) return null;
  return (
    <Panel className="!py-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13px] text-faint">Your deposit</p>
        <p className="font-semibold tabular">{usd(left)}</p>
      </div>
      <p className="mt-1 text-[13px] text-muted">
        {circle.status === STATUS.OPEN
          ? "Covers you if you miss a round. Refunded when the circle ends, or if you leave before it starts."
          : left > 0n
            ? "Covers you if you miss a round. Whatever is left is refunded when the circle ends."
            : "It has gone towards a missed round. Miss another and you'll owe it, and your payout is held until you catch up."}
      </p>
    </Panel>
  );
}
