"use client";

import { useId, useRef, type ReactNode } from "react";
import { WarnIcon } from "@/components/ui";
import { usdErrorMessage, type UsdError } from "@/lib/amounts";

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

/** The `selected` value that means "the custom box", not one of the presets. */
export const CUSTOM = "custom";

/**
 * A row of preset chips plus a "Custom" chip that reveals a typed amount. Presets are identified by the same decimal
 * string a person would type ("5", "0.25"), so a preset and a typed value go through the same parser.
 */
export function PresetsOrCustom({
  label,
  presets,
  big,
  selected,
  onSelect,
  text,
  onText,
  inputLabel,
  prefix,
  placeholder,
  error,
  note,
}: {
  /** Names the chip group for screen readers ("Amount to add now"). */
  label: string;
  presets: { value: string; label: ReactNode }[];
  big?: boolean;
  /** A preset's value, or CUSTOM. */
  selected: string;
  onSelect: (value: string) => void;
  text: string;
  onText: (text: string) => void;
  /** The visible label above the box ("Custom amount"). */
  inputLabel: string;
  /** "$" for dollar fields. */
  prefix?: string;
  placeholder?: string;
  /** Why the typed value can't be used. */
  error?: ReactNode;
  /** A helper line under the box while there's no error. */
  note?: ReactNode;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const custom = selected === CUSTOM;
  return (
    <div>
      <div role="group" aria-label={label} className="flex gap-2">
        {presets.map((p) => (
          <Choice key={p.value} big={big} on={selected === p.value} onClick={() => onSelect(p.value)}>
            {p.label}
          </Choice>
        ))}
        <Choice
          on={custom}
          onClick={() => {
            onSelect(CUSTOM);
            requestAnimationFrame(() => input.current?.focus());
          }}
        >
          Custom
        </Choice>
      </div>
      {custom && (
        <div className="mt-3">
          <label htmlFor={`${id}-input`} className="block text-[13px] font-medium text-muted">
            {inputLabel}
          </label>
          <div className="relative mt-1.5">
            {prefix && (
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[16px] font-semibold text-muted">
                {prefix}
              </span>
            )}
            <input
              ref={input}
              id={`${id}-input`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              value={text}
              placeholder={placeholder}
              onChange={(e) => onText(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${id}-msg`}
              className={`w-full rounded-xl border bg-card py-3 pr-4 text-[16px] font-semibold text-ink tabular outline-none transition-colors placeholder:font-normal placeholder:text-faint focus:border-accent ${
                prefix ? "pl-8" : "pl-4"
              } ${error ? "border-adire-300" : "border-line"}`}
            />
          </div>
          <div id={`${id}-msg`} aria-live="polite">
            {error ? (
              <p className="mt-2 flex items-start gap-2 text-[14px] text-ink">
                <WarnIcon />
                <span className="min-w-0 flex-1">{error}</span>
              </p>
            ) : note ? (
              <p className="mt-2 text-[14px] text-muted">{note}</p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

/** The line under a dollar box for a failed `checkUsd`. Nothing while the box is empty; a balance problem links to Add USDC. */
export function usdError(
  check: { ok: true } | { ok: false; error: UsdError } | undefined,
  ctx: { balance?: bigint; perCap?: bigint; room?: bigint },
): ReactNode {
  if (!check || check.ok || check.error === "empty") return undefined;
  if (check.error === "balance")
    return (
      <>
        {usdErrorMessage("balance", ctx)}{" "}
        <a href="/deposit" className="font-semibold underline">
          Add USDC
        </a>
      </>
    );
  return usdErrorMessage(check.error, ctx);
}
