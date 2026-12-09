"use client";

import Link from "next/link";
import type { Address } from "viem";
import { AppShell } from "@/components/AppShell";
import { Chip, Notice, Panel } from "@/components/ui";
import { Reminders } from "@/components/Reminders";
import { useKoloAuth } from "@/lib/auth";
import { shortAddress, usd } from "@/lib/format";
import { STATUS, useCircle, useCircleDetail, useRecap, type CircleView, type MemberState } from "@/hooks/useKolo";
import { BasketChips, every, same, type Detail } from "./parts/shared";
import { TurnOrder } from "./parts/TurnOrder";
import { WhoPaid } from "./parts/WhoPaid";
import { Payouts } from "./parts/Payouts";
import { DepositCard, PayCard } from "./parts/PayCard";
import { CopyInviteButton, InviteCard } from "./parts/InviteCard";
import { JoinView, LeaveButton, OpenNotices, OrganizerJoin, Organize, Terms } from "./parts/OpenCircle";

export function CircleScreen({ idParam }: { idParam: string }) {
  const id = /^\d{1,12}$/.test(idParam) ? BigInt(idParam) : undefined;
  const { circle, notFound } = useCircle(id);
  const detail = useCircleDetail(circle);
  const auth = useKoloAuth();

  if (id === undefined || notFound)
    return (
      <AppShell back="/">
        <Panel className="mt-10 text-center md:mx-auto md:max-w-md">
          <p className="font-semibold">This circle doesn&apos;t exist</p>
          <p className="mt-1 text-muted">Check the link with whoever sent it to you.</p>
        </Panel>
      </AppShell>
    );

  const me = auth.address;
  // Wait for "am I a member?" before choosing between the invite and the circle, so members don't see Join flash.
  if (!circle || auth.status === "loading" || (me && detail.isLoading))
    return (
      <AppShell back="/">
        <div className="mt-4 space-y-4 md:mt-0">
          <div className="h-16 w-full max-w-md animate-pulse rounded-2xl bg-card" />
          <div className="h-72 animate-pulse rounded-2xl bg-card" />
        </div>
      </AppShell>
    );

  const myState = me ? detail.members.get(me) : undefined;
  const isMember = Boolean(myState?.isMember);

  // The organizer always gets the circle page (to set the order, start or cancel), even when only organizing.
  if (circle.status === STATUS.OPEN && !isMember && !same(circle.organizer, me))
    return (
      <AppShell back="/">
        <JoinView circle={circle} me={me} />
      </AppShell>
    );

  return <CirclePage circle={circle} detail={detail} me={me} myState={myState} />;
}

// ---------------------------------------------------------------- the circle (members, and anyone once it has started)

function CirclePage({ circle, detail, me, myState }: { circle: CircleView; detail: Detail; me?: Address; myState?: MemberState }) {
  const isMember = Boolean(myState?.isMember);
  const isOrganizer = same(circle.organizer, me);
  const open = circle.status === STATUS.OPEN;
  const active = circle.status === STATUS.ACTIVE;
  const history = active || circle.status === STATUS.CLOSED || circle.status === STATUS.ABANDONED;

  const next = open ? (
    <>
      <OpenNotices circle={circle} me={me} />
      <InviteCard circle={circle} />
    </>
  ) : active ? (
    <>
      <PayCard circle={circle} detail={detail} me={me} myState={myState} />
      <DepositCard circle={circle} myState={myState} />
    </>
  ) : undefined;

  const rail = (
    <>
      {open && <DepositCard circle={circle} myState={myState} />}
      {open && isOrganizer && !isMember && me && <OrganizerJoin circle={circle} me={me} />}
      {open && !isOrganizer && (
        <Panel className="!py-3">
          <LeaveButton circle={circle} />
        </Panel>
      )}
      {active && <InviteCard circle={circle} />}
      {active && isMember && <Reminders address={me} />}
      <p className="px-1 text-[12px] text-faint md:col-span-2 xl:col-span-1">
        Tokenized stocks issued by Coinbase. Their value can go down as well as up.
      </p>
    </>
  );

  return (
    <AppShell back="/" header={<CircleHeader circle={circle} me={me} />} next={next} rail={rail}>
      {active && !isMember && (
        <Notice>
          {isOrganizer
            ? "You're organizing this circle, not saving in it, so there's nothing for you to pay."
            : <>This circle has already started, so it isn&apos;t taking new members.</>}
        </Notice>
      )}
      {circle.status === STATUS.CLOSED && (
        <Panel>
          <p className="font-semibold">This circle has finished</p>
          <p className="mt-1 text-muted">Every round was paid out. Whatever was left of each security deposit went back to its owner.</p>
        </Panel>
      )}
      {circle.status === STATUS.ABANDONED && (
        <Panel>
          <p className="font-semibold">This circle ended early</p>
          <p className="mt-1 text-muted">
            Its stocks couldn&apos;t be bought for over two weeks (for example, a stock&apos;s price was paused for good), so
            the money collected for each round was paid to that round&apos;s recipient in USDC and deposits were returned.
          </p>
        </Panel>
      )}
      {circle.status === STATUS.CANCELLED && (
        <Panel>
          <p className="font-semibold">This circle was cancelled before it started</p>
          <p className="mt-1 text-muted">Everyone&apos;s deposit was returned.</p>
        </Panel>
      )}

      {active && <WeeklyRecap id={circle.id} />}

      {open && (
        <>
          <TurnOrder circle={circle} me={me} />
          {isOrganizer && me && <Organize circle={circle} detail={detail} me={me} />}
          <Terms circle={circle} title="How this circle works" />
        </>
      )}

      {history && (
        <>
          <TurnOrder circle={circle} me={me} />
          <WhoPaid circle={circle} detail={detail} me={me} />
          <Payouts circle={circle} me={me} />
        </>
      )}
    </AppShell>
  );
}

function CircleHeader({ circle, me }: { circle: CircleView; me?: Address }) {
  const allDone = circle.nextRound >= circle.rounds;
  const chip =
    circle.status === STATUS.OPEN ? (
      <Chip>Waiting to start</Chip>
    ) : circle.status === STATUS.ACTIVE ? (
      <Chip tone="accent">{allDone ? "All paid out" : `Round ${circle.nextRound + 1} of ${circle.rounds}`}</Chip>
    ) : circle.status === STATUS.CLOSED ? (
      <Chip>Finished</Chip>
    ) : circle.status === STATUS.ABANDONED ? (
      <Chip>Ended early</Chip>
    ) : (
      <Chip>Cancelled</Chip>
    );
  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-2.5 hidden text-[13px] text-faint md:block">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        <span aria-hidden className="px-2">
          /
        </span>
        Circles
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="text-[28px] leading-[1.1] font-semibold tracking-[-0.045em]">{circle.name}</h1>
            {chip}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px] text-muted">
            <span>
              <b className="font-semibold text-ink tabular">{usd(circle.contribution, { cents: false })}</b> {every(circle.period)}
            </span>
            <span aria-hidden>·</span>
            <span>
              {circle.status === STATUS.OPEN
                ? `${circle.memberCount} of ${circle.maxMembers} joined`
                : `${circle.members.length} ${circle.members.length === 1 ? "member" : "members"}`}
            </span>
            <span aria-hidden className="hidden sm:inline">
              ·
            </span>
            <span className="inline-flex flex-wrap items-center gap-1.5">
              Pot buys <BasketChips circle={circle} />
            </span>
          </div>
          <p className="mt-1.5 text-[13px] text-faint">
            Organized by {same(circle.organizer, me) ? "you" : <span className="font-mono text-[12px]">{shortAddress(circle.organizer)}</span>}
          </p>
        </div>
        {(circle.status === STATUS.OPEN || circle.status === STATUS.ACTIVE) && (
          <div className="hidden md:flex">
            <CopyInviteButton circle={circle} />
          </div>
        )}
      </div>
    </div>
  );
}

function WeeklyRecap({ id }: { id: bigint }) {
  const { data } = useRecap(id);
  if (!data) return null;
  return (
    <Panel>
      <p className="text-[13px] font-semibold text-muted">This week in your circle</p>
      <p className="mt-1">{data.text}</p>
      {data.ai && <p className="mt-2 text-[12px] text-faint">Written by Kolo&apos;s assistant from your circle&apos;s onchain activity.</p>}
    </Panel>
  );
}
