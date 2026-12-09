"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useKoloAuth } from "@/lib/auth";
import { shortAddress } from "@/lib/format";
import { goalTitle, targetProgress } from "@/lib/goals";
import { STATUS, useChainNow, useCircle, useMyCircleIds, useStocks } from "@/hooks/useKolo";
import { useGoals, useMyGoalIds, type GoalView } from "@/hooks/useGoals";
import { Wordmark } from "../Wordmark";
import { ThemeSwitch } from "./ThemeSwitch";
import { ChartIcon, HomeIcon, LockIcon, PlusIcon, ProgressRing, RingIcon, TargetIcon } from "./icons";

/**
 * Desktop navigation (Linear-style). From 1280px it shows your circles and goals by name; between 768 and 1279px it
 * collapses to icons.
 */
export function Sidebar() {
  const path = usePathname();
  const auth = useKoloAuth();
  const signedIn = auth.status === "signed-in";
  const { data: circleIds } = useMyCircleIds(signedIn ? auth.address : undefined);
  const { data: goalIds } = useMyGoalIds(signedIn ? auth.address : undefined);
  const { goals } = useGoals(goalIds ?? []);
  const openGoals = goals.filter((g) => !g.closed);

  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-0.5 overflow-y-auto border-r border-line bg-side px-3 py-5 md:flex">
      <Link href="/" aria-label="Kolo home" className="mb-4 flex h-8 items-center px-2.5 xl:px-2.5">
        <Wordmark className="hidden xl:inline-flex" />
        <span className="xl:hidden">
          <Wordmark className="!text-[20px]" />
        </span>
      </Link>

      <NavItem href="/" label="Home" active={path === "/"} icon={<HomeIcon />} />
      {signedIn && (
        <>
          <Group label="Circles" href="/circles/new" addLabel="Start a circle" />
          <div className="hidden xl:contents">
            {(circleIds ?? []).map((id) => (
              <CircleItem key={id.toString()} id={id} active={path === `/c/${id}`} />
            ))}
            {circleIds?.length === 0 && <Empty href="/circles/new">Start your first circle</Empty>}
          </div>
          <NavItem href="/circles/new" label="New circle" active={path === "/circles/new"} icon={<RingIcon />} compactOnly />

          <Group label="Goals" href="/goals/new" addLabel="Start a goal" />
          <div className="hidden xl:contents">
            {openGoals.map((g) => (
              <GoalItem key={g.id.toString()} goal={g} active={path === `/g/${g.id}`} />
            ))}
            {goals.length === 0 && <Empty href="/goals/new">Save on your own too</Empty>}
          </div>
          <NavItem href="/goals/new" label="New goal" active={path === "/goals/new"} icon={<TargetIcon />} compactOnly />
        </>
      )}

      <div className="flex-1" />

      {signedIn && (
        <Link
          href="/deposit"
          aria-label="Add money"
          className="mx-0.5 mb-2 flex items-center justify-center gap-2 rounded-[10px] bg-btn py-2.5 font-semibold text-btn-ink transition-opacity hover:opacity-92"
        >
          <PlusIcon className="size-4" />
          <span className="hidden xl:inline">Add money</span>
        </Link>
      )}
      <NavItem href="/stats" label="Kolo in numbers" active={path === "/stats"} icon={<ChartIcon />} />
      <ThemeSwitch className="mx-0.5 mt-2 hidden xl:flex" />
      {signedIn && (
        <Link
          href="/account"
          className={`mt-3 flex items-center gap-2.5 border-t border-line px-2 pt-3 ${path === "/account" ? "text-ink" : "text-muted"}`}
        >
          <span aria-hidden className="size-7 shrink-0 rounded-full bg-[conic-gradient(from_200deg,#2e3a9e,#7a63b0,#f3c9a6,#2e3a9e)]" />
          <span className="hidden min-w-0 xl:block">
            <span className="block truncate font-mono text-[12px] text-ink">{shortAddress(auth.address)}</span>
            <span className="block text-[12px] text-faint">Base Account · Face ID</span>
          </span>
        </Link>
      )}
    </aside>
  );
}

function NavItem({ href, label, active, icon, compactOnly }: { href: string; label: string; active: boolean; icon: ReactNode; compactOnly?: boolean }) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`${compactOnly ? "flex xl:hidden" : "flex"} items-center justify-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] font-medium transition-colors xl:justify-start ${
        active ? "border border-line bg-card text-ink shadow-[var(--k-shadow)]" : "border border-transparent text-muted hover:bg-line2 hover:text-ink"
      }`}
    >
      {icon}
      <span className="hidden xl:inline">{label}</span>
    </Link>
  );
}

function Group({ label, href, addLabel }: { label: string; href: string; addLabel: string }) {
  return (
    <div className="hidden items-center justify-between px-2.5 pt-5 pb-1.5 xl:flex">
      <span className="text-[11px] font-medium uppercase tracking-[0.07em] text-faint">{label}</span>
      <Link href={href} aria-label={addLabel} title={addLabel} className="grid size-5 place-items-center rounded text-[16px] leading-none text-muted hover:bg-line2 hover:text-ink">
        +
      </Link>
    </div>
  );
}

function Empty({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="px-2.5 py-1.5 text-[13px] text-faint hover:text-ink">
      {children}
    </Link>
  );
}

function CircleItem({ id, active }: { id: bigint; active: boolean }) {
  const { circle } = useCircle(id);
  const now = useChainNow();
  if (!circle) return <div className="mx-2.5 my-2 h-4 animate-pulse rounded bg-line2" />;
  const deadline = circle.firstDeadline + circle.nextRound * circle.period;
  const live = circle.status === STATUS.ACTIVE && circle.nextRound < circle.rounds;
  const dueSoon = live && deadline - now < 2 * 86400;
  const meta = circle.status === STATUS.OPEN ? `${circle.memberCount}/${circle.maxMembers}` : live ? `R${circle.nextRound + 1}/${circle.rounds}` : "";
  return (
    <Link
      href={`/c/${id}`}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-[7px] text-[14px] font-medium transition-colors ${
        active ? "border-line bg-card text-ink shadow-[var(--k-shadow)]" : "border-transparent text-muted hover:bg-line2 hover:text-ink"
      }`}
    >
      <span aria-hidden className={`size-[7px] shrink-0 rounded-full ${dueSoon ? "bg-gold" : live ? "bg-accent" : "bg-faint"}`} />
      <span className="min-w-0 flex-1 truncate">{circle.name}</span>
      <span className={`text-[12px] tabular ${dueSoon ? "text-gold-ink" : "text-faint"}`}>{dueSoon ? "Due" : meta}</span>
    </Link>
  );
}

function GoalItem({ goal, active }: { goal: GoalView; active: boolean }) {
  const { quotes } = useStocks();
  const now = useChainNow();
  const tickers = goal.basket.map((b) => quotes[b.stockIdx]?.ticker ?? "");
  const locked = goal.unlockTime > now;
  const p = goal.targetShares > 0n ? targetProgress(goal.sharesUI[0] ?? 0n, goal.targetShares) : undefined;
  return (
    <Link
      href={`/g/${goal.id}`}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-[7px] text-[14px] font-medium transition-colors ${
        active ? "border-line bg-card text-ink shadow-[var(--k-shadow)]" : "border-transparent text-muted hover:bg-line2 hover:text-ink"
      }`}
    >
      {locked ? <LockIcon className="size-4 shrink-0" /> : <ProgressRing value={p ?? 0} className="size-4 shrink-0" />}
      <span className="min-w-0 flex-1 truncate">{goalTitle(tickers, goal.targetShares)}</span>
    </Link>
  );
}
