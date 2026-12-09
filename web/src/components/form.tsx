"use client";

import type { ReactNode } from "react";

/** One option in a row of choices (amounts, frequencies, lock dates). `big` = an amount in large tabular figures. */
export function Choice({
  on,
  onClick,
  big,
  className = "",
  children,
}: {
  on: boolean;
  onClick: () => void;
  big?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`min-h-12 flex-1 rounded-xl border px-1.5 sm:px-2 transition-colors duration-150 ${
        big ? "py-2.5 text-[19px] font-semibold tracking-[-0.03em] tabular" : "py-2.5 text-[14px] leading-tight sm:text-[15px]"
      } ${on ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line bg-card text-ink hover:bg-bg2"} ${className}`}
    >
      {children}
    </button>
  );
}

/** A labelled on/off row. The native checkbox stays (keyboard, forms); the track is drawn on top of it. */
export function Switch({ on, onChange, title, hint }: { on: boolean; onChange: (v: boolean) => void; title: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        {hint && <span className="mt-0.5 block text-[14px] text-muted">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span
          aria-hidden
          className="h-7 w-12 rounded-full bg-line transition-colors duration-200 peer-checked:bg-accent peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-300"
        />
        <span
          aria-hidden
          className="absolute top-1 left-1 size-5 rounded-full bg-card shadow-[0_1px_3px_rgb(15_19_48/0.3)] transition-transform duration-200 peer-checked:translate-x-5"
        />
      </span>
    </label>
  );
}

/** A form section: a card with a heading and an optional line under it. */
export function FormSection({ title, hint, aside, children }: { title: ReactNode; hint?: ReactNode; aside?: ReactNode; children?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5 shadow-[var(--k-shadow)] md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em]">{title}</h2>
          {hint && <p className="mt-0.5 text-[14px] text-muted">{hint}</p>}
        </div>
        {aside}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

/** A card that is one switch, with its options underneath while it's on. */
export function SwitchSection({
  on,
  onChange,
  title,
  hint,
  children,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5 shadow-[var(--k-shadow)] md:p-6">
      <Switch on={on} onChange={onChange} title={<span className="text-[16px] tracking-[-0.015em]">{title}</span>} hint={hint} />
      {on && children && <div className="mt-4 border-t border-line2 pt-4">{children}</div>}
    </section>
  );
}

/** The bordered text box used across the forms. Phone-safe: 16px+ so iOS doesn't zoom. */
export const inputClass =
  "w-full rounded-xl border border-line bg-card px-4 py-3 text-[16px] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent";
