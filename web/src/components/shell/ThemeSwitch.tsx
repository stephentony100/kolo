"use client";

import type { ThemePref } from "@/lib/theme";
import { useTheme } from "@/lib/useTheme";

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Auto" },
];

/** Light / Dark / Auto. Switching plays the sunset or sunrise in any sky on screen. */
export function ThemeSwitch({ className = "" }: { className?: string }) {
  const { pref, setPref } = useTheme();
  return (
    <div role="radiogroup" aria-label="Appearance" className={`flex rounded-[10px] border border-line bg-bg2 p-[3px] ${className}`}>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={pref === o.value}
          onClick={() => setPref(o.value)}
          className={`flex-1 rounded-[7px] py-1 text-[12px] font-medium transition-colors ${
            pref === o.value ? "bg-card text-ink shadow-[var(--k-shadow)]" : "text-muted hover:text-ink"
          }`}
          style={{ fontSize: 12 }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One icon button that flips light ↔ dark (the landing nav). */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { resolved, setPref } = useTheme();
  const dark = resolved === "dark";
  return (
    <button
      type="button"
      onClick={() => setPref(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`grid size-9 place-items-center rounded-full border border-current/25 ${className}`}
    >
      {dark ? (
        <svg viewBox="0 0 24 24" className="size-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z" />
        </svg>
      )}
    </button>
  );
}
