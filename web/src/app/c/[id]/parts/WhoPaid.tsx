"use client";

import { Fragment, useState } from "react";
import { encodeFunctionData, erc20Abi, type Address } from "viem";
import { openRound, paidCell, type PaidCell } from "@/lib/circles";
import { CONTRACTS } from "@/lib/chain";
import { shortAddress } from "@/lib/format";
import { STATUS, useChainNow, useMissedContributions, type CircleView } from "@/hooks/useKolo";
import { useKoloAction } from "@/hooks/useKoloAction";
import { Avatar, same, type Detail } from "./shared";

const CELL: Record<PaidCell, { label: string; short: string; className: string }> = {
  paid: { label: "Paid", short: "✓", className: "bg-paid-50 text-paid" },
  covered: { label: "Covered", short: "Dep", className: "bg-line text-ink" },
  missed: { label: "Missed", short: "✕", className: "bg-missed-50 text-missed" },
  due: { label: "Not yet", short: "·", className: "border border-dashed border-line text-faint" },
  future: { label: "–", short: "–", className: "text-faint" },
};

/**
 * Members × rounds. Paid (green), covered by their deposit after the grace period (neutral: it still counts as a
 * missed payment), missed and owed (red), not paid yet (dashed), not open yet (–).
 */
export function WhoPaid({ circle, detail, me }: { circle: CircleView; detail: Detail; me?: Address }) {
  const now = useChainNow();
  const { data: missedLogs } = useMissedContributions(circle.id);
  const [funding, setFunding] = useState<Address | null>(null);
  const isOrganizer = same(circle.organizer, me);
  const open = circle.status === STATUS.ACTIVE ? openRound(circle, now) : -1;
  const current = circle.status === STATUS.ACTIVE && circle.nextRound < circle.rounds ? circle.nextRound : -1;
  const covered = new Set((missedLogs ?? []).filter((m) => m.covered).map((m) => `${m.round}:${m.member.toLowerCase()}`));
  const rounds = Array.from({ length: circle.rounds }, (_, r) => r);

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--k-shadow)]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line2 px-5 py-3.5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Who&apos;s paid</h2>
        <span className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-faint">
          <Legend className="bg-paid">Paid</Legend>
          <Legend className="border border-faint/60 bg-line">Covered by deposit</Legend>
          <Legend className="bg-missed">Missed</Legend>
          <Legend className="border border-dashed border-faint">Not yet</Legend>
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[1] border-b border-line2 bg-card py-2.5 pr-2 pl-5 text-left text-[11px] font-medium tracking-[0.06em] text-faint uppercase">
                Member
              </th>
              {rounds.map((r) => (
                <th
                  key={r}
                  scope="col"
                  className={`border-b border-line2 px-1.5 py-2.5 text-center text-[11px] font-medium tracking-[0.06em] whitespace-nowrap uppercase ${r === current ? "text-ink" : "text-faint"}`}
                >
                  <span className={r === current ? "inline-block rounded-md bg-accent-soft px-1.5 text-accent" : undefined}>
                    <span className="md:hidden">R{r + 1}</span>
                    <span className="hidden md:inline">Round {r + 1}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {circle.order.map((a, i) => {
              const m = detail.members.get(a);
              const isMe = same(a, me);
              return (
                <Fragment key={a}>
                  <tr className="[&:last-child>*]:border-b-0">
                    <th scope="row" className="sticky left-0 z-[1] border-b border-line2 bg-card py-2.5 pr-2 pl-5 text-left font-normal whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <Avatar index={i} />
                        <div className="min-w-0">
                          <p className={isMe ? "font-semibold" : "font-mono text-[12px]"}>{isMe ? "You" : shortAddress(a)}</p>
                          {m && m.missed > 0 && (
                            <p className="text-[12px] font-medium text-missed">{m.missed} missed</p>
                          )}
                          {isOrganizer && circle.status === STATUS.ACTIVE && !isMe && funding !== a && (
                            <button type="button" onClick={() => setFunding(a)} className="text-[12px] font-semibold text-accent">
                              Send them USDC
                            </button>
                          )}
                        </div>
                      </div>
                    </th>
                    {rounds.map((r) => {
                      const state = m
                        ? paidCell({
                            paidMask: m.paidMask,
                            round: r,
                            open,
                            finalized: detail.rounds[r]?.finalized ?? false,
                            covered: covered.has(`${r}:${a.toLowerCase()}`),
                          })
                        : "future";
                      const c = CELL[state];
                      return (
                        <td key={r} className="border-b border-line2 px-1.5 py-2.5 text-center">
                          {state === "future" ? (
                            <span className="text-faint" aria-label="Not open yet">–</span>
                          ) : (
                            <span
                              className={`relative inline-flex h-7 min-w-8 items-center justify-center gap-1 rounded-[7px] px-1.5 text-[12px] font-medium md:min-w-[92px] ${c.className}`}
                            >
                              <span aria-hidden className="md:hidden">{c.short}</span>
                              <span className="sr-only md:not-sr-only">
                                {state === "paid" ? "✓ " : ""}
                                {c.label}
                              </span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  {funding === a && (
                    <tr>
                      <td colSpan={rounds.length + 1} className="border-b border-line2 bg-bg2/50 px-5 py-3">
                        {/* The row spans every round; keep the form inside the visible part of a scrolled table. */}
                        <div className="sticky left-5 max-w-[calc(100vw-4.5rem)]">
                          <FundMember to={a} onDone={() => setFunding(null)} />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Legend({ className, children }: { className: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={`size-2 rounded-full ${className}`} />
      {children}
    </span>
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
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[14px] text-muted">Send {shortAddress(to)}</span>
      <span className="text-muted">$</span>
      <input
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
        aria-label="Amount of USDC to send"
        className="w-20 rounded-xl border border-line bg-card px-3 py-2 text-[16px]"
      />
      <button
        type="button"
        onClick={send}
        disabled={action.busy}
        className="rounded-xl bg-btn px-4 py-2 font-semibold text-btn-ink disabled:opacity-50"
      >
        {action.busy ? "Sending" : "Send"}
      </button>
      <button type="button" onClick={onDone} className="px-2 text-muted">
        Cancel
      </button>
      {action.error && <span className="text-[13px] text-missed">{action.error}</span>}
    </div>
  );
}
