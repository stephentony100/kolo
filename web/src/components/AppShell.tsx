"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useKoloAuth } from "@/lib/auth";
import { shortAddress } from "@/lib/format";
import { IS_LOCAL } from "@/lib/chain";
import { DevBar } from "./DevBar";
import { GasStarterNotice } from "./GasStarterNotice";
import { Wordmark } from "./Wordmark";
import { Sidebar } from "./shell/Sidebar";
import { BackIcon, HomeIcon, PlusIcon, RingIcon, TargetIcon } from "./shell/icons";

const TABS = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/circles/new", label: "New circle", icon: RingIcon },
  { href: "/goals/new", label: "New goal", icon: TargetIcon },
  { href: "/deposit", label: "Add money", icon: PlusIcon },
];

/**
 * The app frame. Phone: wordmark/back header, one column, bottom tab bar. Tablet and up: sidebar, a wide content
 * column, and (when `rail` is given) a right rail for "what to do next". On phone and tablet the rail comes first,
 * so the next action is always the first thing you see.
 */
export function AppShell({
  children,
  title,
  back,
  header,
  next,
  rail,
}: {
  children: ReactNode;
  title?: string;
  back?: string;
  /** Page title row, always first. */
  header?: ReactNode;
  /** The one thing to do now (pay, join, collect). Top of the rail on desktop, right under the header on phone. */
  next?: ReactNode;
  /** Secondary side content. Right rail on desktop, after the main content on phone. */
  rail?: ReactNode;
}) {
  const path = usePathname();
  const auth = useKoloAuth();
  const signedIn = auth.status === "signed-in";
  return (
    <div className="min-h-dvh">
      {IS_LOCAL && <DevBar />}
      <div className="md:grid md:grid-cols-[72px_minmax(0,1fr)] xl:grid-cols-[256px_minmax(0,1fr)]">
        <Sidebar />
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col md:max-w-none">
          {/* phone header */}
          <header className="relative flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),12px)] pb-2 md:hidden">
            {back ? (
              <Link href={back} className="-ml-2 grid size-10 place-items-center rounded-full text-ink hover:bg-card" aria-label="Back">
                <BackIcon className="size-6" />
              </Link>
            ) : (
              <Link href="/" aria-label="Kolo home">
                <Wordmark />
              </Link>
            )}
            {title && <h1 className="absolute left-1/2 -translate-x-1/2 text-lg font-semibold">{title}</h1>}
            {signedIn && (
              <Link
                href="/account"
                aria-label="Your account"
                className="flex items-center gap-2 rounded-full border border-line bg-card py-1.5 pr-3 pl-1.5 font-mono text-[12px] text-muted"
              >
                <span aria-hidden className="size-6 rounded-full bg-[conic-gradient(from_200deg,#2e3a9e,#7a63b0,#f3c9a6,#2e3a9e)]" />
                {shortAddress(auth.address)}
              </Link>
            )}
          </header>

          <main className="w-full flex-1 px-4 pb-28 md:mx-auto md:max-w-[1240px] md:px-8 md:pt-7 md:pb-16 xl:px-10">
            {back && back !== "/" && (
              <Link href={back} className="mb-4 hidden items-center gap-1 text-[13px] text-muted hover:text-ink md:inline-flex">
                <BackIcon className="size-4" /> Back
              </Link>
            )}
            {/* Every page with something to sign is under this shell, so one mount covers them all. */}
            {signedIn && <GasStarterNotice className="mb-4 md:mb-6" />}
            {header && <div className="mb-6">{header}</div>}
            {rail || next ? (
              // `next` mounts once at every width (it holds pay/join state). Desktop: content left, a sticky rail right
              // with `next` on top. Phone and tablet: the aside is `display: contents` and `order` puts `next` above
              // the content and the rail after it.
              <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
                <div className="flex min-w-0 flex-col gap-6 max-xl:order-2">{children}</div>
                <aside className="contents xl:sticky xl:top-7 xl:flex xl:flex-col xl:gap-4">
                  {next && <div className="grid gap-4 md:grid-cols-2 max-xl:order-1 xl:flex xl:flex-col">{next}</div>}
                  {rail && <div className="grid gap-4 md:grid-cols-2 max-xl:order-3 xl:flex xl:flex-col">{rail}</div>}
                </aside>
              </div>
            ) : (
              children
            )}
          </main>
        </div>
      </div>

      {signedIn && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-[480px] border-t border-line bg-bg/90 px-2 pt-2 pb-[max(env(safe-area-inset-bottom),8px)] backdrop-blur-md md:hidden"
        >
          <ul className="grid grid-cols-4">
            {TABS.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[12px] ${active ? "font-semibold text-ink" : "text-muted"}`}
                  >
                    <Icon active={active} className="size-6" />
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

/** Page title row for desktop and phone: eyebrow, h1, and actions on the right. */
export function PageHeader({ eyebrow, title, actions, children }: { eyebrow?: ReactNode; title: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-faint">{eyebrow}</p>}
        <h1 className="mt-1.5 text-[28px] leading-[1.1] font-semibold tracking-[-0.045em]">{title}</h1>
        {children}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
