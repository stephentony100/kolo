"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { STOCK_LOGOS } from "@/lib/logos";

type Variant = "primary" | "secondary" | "quiet";
type Size = "md" | "lg";

const variants: Record<Variant, string> = {
  primary:
    "bg-btn text-btn-ink hover:opacity-92 active:scale-[0.99] shadow-[0_10px_24px_-14px_rgb(15_19_48/0.7)] disabled:opacity-40 disabled:shadow-none",
  secondary: "bg-card text-ink border border-line shadow-[var(--k-shadow)] hover:bg-bg2 active:bg-bg2 disabled:text-muted",
  quiet: "text-accent underline-offset-4 hover:underline disabled:text-muted",
};
const sizes: Record<Size, string> = {
  lg: "w-full rounded-xl px-5 py-3.5 text-[16px]",
  md: "rounded-[10px] px-3.5 py-2 text-[14px]",
};

export function Button({
  variant = "primary",
  size = "lg",
  busy,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; busy?: boolean }) {
  const shape = variant === "quiet" ? "px-1 py-2" : sizes[size];
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`${shape} inline-flex items-center justify-center gap-2 font-semibold transition-[background-color,opacity,transform] duration-150 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    >
      {busy ? (
        <>
          <Spinner /> {children}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "lg",
  className = "",
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}) {
  const shape = variant === "quiet" ? "px-1 py-2" : `${sizes[size]} ${size === "lg" ? "flex" : "inline-flex"}`;
  return (
    <Link href={href} className={`${shape} items-center justify-center gap-2 text-center font-semibold transition-colors ${variants[variant]} ${className}`}>
      {children}
    </Link>
  );
}

export function Spinner() {
  return (
    <svg className="size-4 animate-spin" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-card p-5 shadow-[var(--k-shadow)] ${className}`}>{children}</section>;
}

/** A panel with a titled header row, for lists (circles, stocks, payouts). */
export function ListPanel({ title, aside, children, className = "" }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--k-shadow)] ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line2 px-5 py-3.5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
        {aside && <span className="text-[13px] text-faint">{aside}</span>}
      </div>
      <div className="divide-y divide-line2">{children}</div>
    </section>
  );
}

/**
 * An inline message. `warn` is a caution (indigo tint plus a warning glyph), never gold: gold is kept for money
 * arriving, which is what `arrived` is for. `ok` / `error` are green and red, so only use them for paid / missed / failed.
 */
export function Notice({
  tone = "info",
  className = "",
  children,
}: {
  tone?: "info" | "warn" | "error" | "ok" | "arrived";
  className?: string;
  children: ReactNode;
}) {
  const t = {
    info: "bg-accent-soft text-ink",
    warn: "bg-accent-soft text-ink border border-adire-300/45",
    error: "bg-missed-50 text-missed",
    ok: "bg-paid-50 text-paid",
    arrived: "bg-gold-50 text-gold-ink border border-gold-line",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-[15px] ${t} ${className}`}>
      {tone === "warn" ? (
        <div className="flex items-start gap-2.5">
          <WarnIcon />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

export function WarnIcon() {
  return (
    <svg viewBox="0 0 20 20" className="mt-[3px] size-4 shrink-0 text-accent" fill="none" aria-hidden>
      <path d="M10 3.2 17.4 16H2.6L10 3.2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M10 8.2v3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10" cy="13.9" r="0.95" fill="currentColor" />
    </svg>
  );
}

type ChipTone = "neutral" | "gold" | "paid" | "missed" | "accent";
const chipTones: Record<ChipTone, string> = {
  neutral: "border-line bg-card text-muted",
  gold: "border-gold-line bg-gold-50 text-gold-ink",
  paid: "border-transparent bg-paid-50 text-paid",
  missed: "border-transparent bg-missed-50 text-missed",
  accent: "border-transparent bg-accent-soft text-accent",
};
export function Chip({ tone = "neutral", children, className = "" }: { tone?: ChipTone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${chipTones[tone]} ${className}`}>
      {children}
    </span>
  );
}

/** Small uppercase label above a value or section. */
export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[11px] font-medium uppercase tracking-[0.07em] text-faint ${className}`}>{children}</p>;
}

/** The company's logo on a tile in its brand colour; falls back to the ticker. */
export function StockMark({ ticker, size = 32 }: { ticker: string; size?: number }) {
  const logo = STOCK_LOGOS[ticker];
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center font-semibold shadow-[inset_0_0_0_1px_rgb(127_127_160/0.18)]"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        background: logo?.bg ?? "var(--k-accent-soft)",
        color: logo?.fg ?? "var(--k-ink)",
        fontSize: size * (ticker.length > 3 ? 0.26 : 0.32),
      }}
    >
      {logo ? (
        <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6}>
          <path fill="currentColor" d={logo.d} />
        </svg>
      ) : (
        ticker
      )}
    </span>
  );
}

export function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <span className="text-muted">{label}</span>
      <span className="text-right font-semibold tabular">{value}</span>
    </div>
  );
}

/**
 * The screen's one main action. On a phone it is pinned above the bottom nav so it is visible without scrolling
 * (invite links must join in ≤2 taps); from tablet up it sits inline where it is placed. `withNav` = the bottom nav
 * is showing (signed in).
 */
export function ActionBar({ children, withNav }: { children: ReactNode; withNav: boolean }) {
  return (
    <>
      <div className="h-40 md:hidden" aria-hidden />
      <div
        className={`fixed inset-x-0 z-20 mx-auto max-w-[480px] space-y-2 bg-gradient-to-t from-bg from-60% to-transparent px-4 pt-8 md:static md:mx-0 md:mt-6 md:max-w-none md:bg-none md:p-0 ${
          withNav ? "bottom-[calc(max(env(safe-area-inset-bottom),8px)+64px)] pb-3" : "bottom-0 pb-[max(env(safe-area-inset-bottom),16px)]"
        }`}
      >
        {children}
      </div>
    </>
  );
}
