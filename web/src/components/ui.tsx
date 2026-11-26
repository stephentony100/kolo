"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "quiet";

const variants: Record<Variant, string> = {
  primary:
    "bg-night text-white active:scale-[0.99] shadow-[0_12px_28px_-16px_rgb(21_26_69/0.9)] disabled:bg-adire-100 disabled:text-adire-300 disabled:shadow-none",
  secondary: "bg-white text-night ring-1 ring-line active:bg-adire-50 disabled:text-muted",
  quiet: "text-adire-600 underline-offset-4 hover:underline disabled:text-muted",
};

export function Button({
  variant = "primary",
  busy,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const shape = variant === "quiet" ? "px-1 py-2" : "w-full rounded-full px-5 py-4 text-[17px]";
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`${shape} font-bold transition-[background-color,transform] duration-150 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    >
      {busy ? <span className="inline-flex items-center gap-2"><Spinner /> {children}</span> : children}
    </button>
  );
}

export function ButtonLink({ href, variant = "primary", children }: { href: string; variant?: Variant; children: ReactNode }) {
  const shape = variant === "quiet" ? "px-1 py-2" : "block w-full rounded-full px-5 py-4 text-center text-[17px]";
  return (
    <Link href={href} className={`${shape} font-bold transition-colors ${variants[variant]}`}>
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
  return <section className={`rounded-[28px] bg-card p-5 ring-1 ring-line/60 ${className}`}>{children}</section>;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "ok"; children: ReactNode }) {
  const t = {
    info: "bg-adire-50 text-night",
    warn: "bg-haze-50 text-[#6b3f14]",
    error: "bg-missed-50 text-missed",
    ok: "bg-paid-50 text-paid",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-2xl px-4 py-3 text-[15px] ${t}`}>
      {children}
    </div>
  );
}

/** Ticker monogram. We don't load issuer-hosted logos: their domains can be blocked on some networks. */
export function StockMark({ ticker, size = 40 }: { ticker: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center rounded-full bg-adire-50 font-display text-night"
      style={{ width: size, height: size, fontSize: size * (ticker.length > 3 ? 0.28 : 0.34) }}
    >
      {ticker}
    </span>
  );
}

export function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <span className="text-muted">{label}</span>
      <span className="text-right font-bold tabular">{value}</span>
    </div>
  );
}

/**
 * The screen's one main action, pinned above the bottom nav so it is visible without scrolling
 * (invite links must join in ≤2 taps). `withNav` = the bottom nav is showing (signed in).
 */
export function ActionBar({ children, withNav }: { children: ReactNode; withNav: boolean }) {
  return (
    <>
      <div className="h-40" aria-hidden />
      <div
        className={`fixed inset-x-0 z-20 mx-auto max-w-[480px] space-y-2 bg-gradient-to-t from-paper from-60% to-paper/0 px-4 pt-8 ${
          withNav ? "bottom-[calc(max(env(safe-area-inset-bottom),8px)+64px)] pb-3" : "bottom-0 pb-[max(env(safe-area-inset-bottom),16px)]"
        }`}
      >
        {children}
      </div>
    </>
  );
}
