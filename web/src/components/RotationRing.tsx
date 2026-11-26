"use client";

import type { ReactNode } from "react";

export type Slot = {
  /** payout position, 1-based (payout order is a real sequence, so it is numbered) */
  position: number;
  state: "paid-out" | "turn" | "upcoming" | "held";
  isMe: boolean;
};

/**
 * The circle itself: one arc per member in payout order. Filled arcs have been paid out, the gold arc is
 * whose turn it is now, and outlined arcs are still to come. The centre carries the pot.
 */
export function RotationRing({ slots, children, size = 280 }: { slots: Slot[]; children?: ReactNode; size?: number }) {
  const n = Math.max(slots.length, 1);
  const c = size / 2;
  const r = size / 2 - 26;
  const stroke = 16;
  const gapDeg = n > 1 ? Math.min(10, 120 / n) : 0;
  const seg = 360 / n;

  const polar = (deg: number, radius: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [c + radius * Math.cos(a), c + radius * Math.sin(a)] as const;
  };
  const arc = (start: number, end: number) => {
    const [x1, y1] = polar(start, r);
    const [x2, y2] = polar(end, r);
    const large = end - start > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
  };

  const color = (s: Slot["state"]) =>
    s === "paid-out" ? "var(--color-adire-800)" : s === "turn" ? "var(--color-gold)" : s === "held" ? "var(--color-missed)" : "var(--color-adire-100)";

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={describe(slots)}>
        {n === 1 ? (
          <circle cx={c} cy={c} r={r} fill="none" stroke={color(slots[0]?.state ?? "upcoming")} strokeWidth={stroke} />
        ) : (
          slots.map((s, i) => {
            const start = i * seg + gapDeg / 2;
            const end = (i + 1) * seg - gapDeg / 2;
            return (
              <path
                key={i}
                d={arc(start, end)}
                fill="none"
                stroke={color(s.state)}
                strokeWidth={stroke}
                strokeLinecap="round"
                className={s.state === "turn" ? "kolo-turn" : undefined}
              />
            );
          })
        )}
        {slots.map((s, i) => {
          const [x, y] = polar((i + 0.5) * seg, r + 0.5);
          const filled = s.state === "paid-out" || s.state === "held";
          return (
            <g key={`m${i}`}>
              <circle
                cx={x}
                cy={y}
                r={13}
                fill={s.isMe ? "var(--color-ink)" : filled ? "white" : "var(--color-paper)"}
                stroke={s.state === "turn" ? "var(--color-gold)" : "var(--color-adire-100)"}
                strokeWidth={2}
              />
              <text
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={s.isMe ? 9 : 12}
                fontWeight={700}
                fill={s.isMe ? "white" : "var(--color-adire-800)"}
                style={{ fontFamily: "var(--font-display)" }}
              >
                {s.isMe ? "YOU" : s.position}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div className="max-w-[60%]">{children}</div>
      </div>
      <style>{`
        @keyframes kolo-turn { 0%,100% { stroke-opacity: 1 } 50% { stroke-opacity: .55 } }
        .kolo-turn { animation: kolo-turn 2.4s ease-in-out infinite; }
      `}</style>
    </div>
  );
}

function describe(slots: Slot[]): string {
  const paid = slots.filter((s) => s.state === "paid-out").length;
  const turn = slots.find((s) => s.state === "turn");
  const me = slots.find((s) => s.isMe);
  return [
    `${slots.length} members, ${paid} paid out.`,
    turn ? `Position ${turn.position} receives the current pot.` : "",
    me ? `You are position ${me.position}.` : "",
  ].join(" ");
}
