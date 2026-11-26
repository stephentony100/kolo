"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useKoloAuth } from "@/lib/auth";
import { shortAddress } from "@/lib/format";
import { IS_LOCAL } from "@/lib/chain";
import { DevBar } from "./DevBar";
import { Wordmark } from "./Sunrise";

const NAV = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/circles/new", label: "New circle", icon: RingIcon },
  { href: "/goals/new", label: "New goal", icon: TargetIcon },
  { href: "/deposit", label: "Add money", icon: PlusIcon },
];

export function AppShell({ children, title, back }: { children: ReactNode; title?: string; back?: string }) {
  const path = usePathname();
  const auth = useKoloAuth();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      {IS_LOCAL && <DevBar />}
      <header className="relative flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),12px)] pb-2">
        {back ? (
          <Link href={back} className="-ml-2 grid size-10 place-items-center rounded-full text-night hover:bg-white" aria-label="Back">
            <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        ) : (
          <Link href="/" aria-label="Kolo home">
            <Wordmark />
          </Link>
        )}
        {title && <h1 className="absolute left-1/2 -translate-x-1/2 text-lg font-bold">{title}</h1>}
        {auth.status === "signed-in" && (
          <Link href="/account" aria-label="Your account" className="flex items-center gap-2 rounded-full bg-white py-1.5 pr-3 pl-1.5 text-sm text-muted ring-1 ring-line/70 tabular">
            <span aria-hidden className="size-6 rounded-full sky" />
            {shortAddress(auth.address)}
          </Link>
        )}
      </header>
      <main className="flex-1 px-4 pb-28">{children}</main>
      {auth.status === "signed-in" && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-[480px] border-t border-line/80 bg-paper/90 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur-md"
        >
          <ul className="grid grid-cols-4">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[13px] ${active ? "text-night font-bold" : "text-muted"}`}
                  >
                    <Icon active={active} />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

function HomeIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
function RingIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 2.3" />
      {active && <circle cx="12" cy="12" r="3.5" fill="currentColor" />}
    </svg>
  );
}
function TargetIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="4" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
function PlusIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <circle cx="12" cy="12" r="9" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
      <path d="M12 8v8M8 12h8" stroke={active ? "white" : "currentColor"} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
