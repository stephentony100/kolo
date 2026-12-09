"use client";

import { useEffect, useState } from "react";
import { useTheme } from "@/lib/useTheme";
import { Wordmark } from "@/components/Wordmark";

const LINKS = [
  ["Ways to save", "#how"],
  ["Stocks", "#stocks"],
  ["Safety", "#safety"],
  ["FAQ", "#faq"],
] as const;

/** Glass pill over the sky; turns solid (theme surface) once the hero has scrolled away. */
export function Nav({ onOpen, pending }: { onOpen: () => void; pending: boolean }) {
  const { resolved, setPref } = useTheme();
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("top");
    const onScroll = () => setSolid(window.scrollY > (hero?.offsetHeight ?? window.innerHeight) * 0.85);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const dark = resolved === "dark";
  return (
    <nav
      aria-label="Main"
      className={`fixed top-[max(env(safe-area-inset-top),12px)] left-1/2 z-40 flex w-[min(1160px,calc(100%-24px))] -translate-x-1/2 items-center justify-between rounded-full border py-2 pr-2 pl-5 backdrop-blur-[16px] backdrop-saturate-[1.4] transition-[background-color,color,border-color] duration-300 sm:top-4 sm:w-[min(1160px,calc(100%-32px))] ${
        solid ? "border-line bg-[color-mix(in_srgb,var(--k-panel)_84%,transparent)] text-ink" : "border-white/15 bg-[rgb(10_12_40/0.18)] text-white"
      }`}
    >
      <a href="#top" aria-label="Kolo, back to top">
        <Wordmark light={!solid} className="!text-[21px] transition-colors duration-300" />
      </a>
      <div className="hidden items-center gap-7 text-[14px] md:flex">
        {LINKS.map(([label, href]) => (
          <a key={href} href={href} className="opacity-90 transition-opacity hover:opacity-100">
            {label}
          </a>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPref(dark ? "light" : "dark")}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          title={dark ? "Light mode" : "Dark mode"}
          className="grid size-10 place-items-center rounded-full border border-current/25 transition-colors hover:bg-current/10"
        >
          {dark ? (
            <svg viewBox="0 0 24 24" className="size-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="size-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
            </svg>
          )}
        </button>
        <button
          type="button"
          onClick={onOpen}
          disabled={pending}
          className={`rounded-full px-4 py-[9px] text-[14px] font-semibold transition-colors disabled:opacity-70 ${
            solid ? "bg-btn text-btn-ink" : "bg-white text-[#0b0f2e]"
          }`}
        >
          Open app
        </button>
      </div>
    </nav>
  );
}
