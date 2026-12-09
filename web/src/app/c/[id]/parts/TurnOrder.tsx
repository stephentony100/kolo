"use client";

import type { Address } from "viem";
import { ListPanel } from "@/components/ui";
import { roundDeadline } from "@/lib/circles";
import { day, shortAddress } from "@/lib/format";
import { STATUS, usePayouts, type CircleView } from "@/hooks/useKolo";
import { same } from "./shared";

type Step = { key: string; who: Address | null; state: "done" | "held" | "now" | "upcoming" | "open"; isMe: boolean; note: string };

/**
 * Who receives each round's pot, as a timeline: paid out = green tick, this round = indigo, your turn = gold glow.
 * Horizontal from tablet up, a vertical list on phones. Before the circle starts it shows who has joined.
 */
export function TurnOrder({ circle, me }: { circle: CircleView; me?: Address }) {
  const { data: payouts } = usePayouts(circle.status === STATUS.OPEN ? undefined : circle.id);
  const held = new Set((payouts ?? []).filter((p) => p.held).map((p) => p.round));
  const allDone = circle.nextRound >= circle.rounds;

  const steps: Step[] =
    circle.status === STATUS.OPEN
      ? Array.from({ length: circle.maxMembers }, (_, i) => {
          const who = circle.order[i] ?? null;
          return {
            key: who ?? `open-${i}`,
            who,
            state: who ? "upcoming" : "open",
            isMe: same(who ?? undefined, me),
            note: `Round ${i + 1}`,
          };
        })
      : circle.order.map((who, i) => {
          const done = i < circle.nextRound;
          const state = done ? (held.has(i) ? "held" : "done") : i === circle.nextRound && !allDone && circle.status === STATUS.ACTIVE ? "now" : "upcoming";
          return {
            key: who,
            who,
            state,
            isMe: same(who, me),
            note: done
              ? `Round ${i + 1} · paid out${held.has(i) ? ", held" : ""}`
              : `Round ${i + 1} · ${day(roundDeadline(circle, i))}`,
          };
        });

  return (
    <ListPanel
      title="Turn order"
      aside={
        <span className="hidden sm:inline">
          {circle.status === STATUS.OPEN ? "Who receives the pot, in order" : "Each round's pot goes to one member"}
        </span>
      }
    >
      <ol className="flex flex-col p-5 md:grid md:auto-cols-[minmax(132px,1fr)] md:grid-flow-col md:overflow-x-auto">
        {steps.map((s, i) => {
          const last = i === steps.length - 1;
          const done = s.state === "done" || s.state === "held";
          const you = s.isMe && !done;
          const bubble = done
            ? "border-paid bg-paid text-white"
            : you
              ? "border-gold bg-gold text-[#1d1404] shadow-[0_0_0_6px_color-mix(in_srgb,var(--k-gold)_22%,transparent)]"
              : s.state === "now"
                ? "border-accent bg-card text-accent"
                : s.state === "open"
                  ? "border-dashed border-line bg-card text-faint"
                  : "border-line bg-card text-muted";
          return (
            <li key={s.key} className="relative flex items-start gap-3 pb-5 last:pb-0 md:block md:pr-3 md:pb-0">
              {!last && (
                <span
                  aria-hidden
                  className={`absolute top-8 bottom-1 left-[13px] w-0.5 md:top-[13px] md:right-0 md:bottom-auto md:left-7 md:h-0.5 md:w-auto ${done ? "bg-paid" : "bg-line"}`}
                />
              )}
              <span className={`relative grid size-7 shrink-0 place-items-center rounded-full border-2 text-[12px] font-semibold ${bubble}`}>
                {done ? (
                  <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
                    <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              <div className="min-w-0 pt-0.5 md:mt-2.5 md:pt-0">
                <p className={`truncate font-semibold ${s.who && !s.isMe ? "font-mono text-[12px]" : "text-[14px]"} ${s.who ? "" : "text-faint"}`}>
                  {s.who ? (s.isMe ? "You" : shortAddress(s.who)) : "Open spot"}
                </p>
                <p className={`text-[12px] ${you ? "text-gold-ink" : "text-muted"}`}>
                  {s.note}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </ListPanel>
  );
}
