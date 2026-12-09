import { parseEventLogs, type Log } from "viem";
import { koloCirclesAbi, koloVaultAbi } from "../../shared/src/abis.ts";
import { config } from "./config.ts";
import { publicClient } from "./chain.ts";
import { addBig, trackWallet, type State } from "./store.ts";
import type { Outbox } from "./notify.ts";

/** Events older than this when first seen are indexed silently (no notification spam on a full resync), while a few hours of agent downtime still notifies. */
const LIVE_WINDOW_S = 6 * 3600;

/**
 * Pulls contract events since the last indexed block in chunks (Base has 200 ms blocks, and public RPCs
 * cap eth_getLogs ranges), updates the index + stats and queues event-driven notifications.
 */
export async function syncIndex(state: State, outbox: Outbox, now: number): Promise<number> {
  // cacheTime 0: viem caches the block number for a few seconds, which would hide blocks mined earlier in this tick.
  const head = await publicClient.getBlockNumber({ cacheTime: 0 });
  let from = BigInt(state.lastBlock) + 1n;
  let processed = 0;
  while (from <= head) {
    const to = from + config.logChunk - 1n > head ? head : from + config.logChunk - 1n;
    const logs = await publicClient.getLogs({ address: [config.circles, config.vault], fromBlock: from, toBlock: to });
    const blockTimes = new Map<bigint, number>();
    for (const log of logs) {
      if (log.blockNumber !== null && !blockTimes.has(log.blockNumber)) {
        const b = await publicClient.getBlock({ blockNumber: log.blockNumber });
        blockTimes.set(log.blockNumber, Number(b.timestamp));
      }
    }
    for (const log of logs) {
      const ts = blockTimes.get(log.blockNumber!) ?? now;
      apply(state, outbox, log, ts, now - ts < LIVE_WINDOW_S);
      processed++;
    }
    state.lastBlock = to.toString();
    from = to + 1n;
  }
  return processed;
}

/** Applies one log to the index. Exported for tests. */
export function apply(state: State, outbox: Outbox, log: Log, ts: number, live: boolean) {
  const isCircles = log.address.toLowerCase() === config.circles.toLowerCase();
  const [ev] = parseEventLogs({ abi: isCircles ? koloCirclesAbi : koloVaultAbi, logs: [log] }) as unknown as {
    eventName: string;
    args: Record<string, unknown>;
  }[];
  if (!ev) return;
  const a = ev.args;
  const id = String(a.id ?? "");
  const c = state.circles[id];

  switch (ev.eventName) {
    case "CircleCreated":
      state.circles[id] = {
        id,
        name: String(a.name),
        organizer: String(a.organizer).toLowerCase(),
        members: [],
        status: "open",
        contribution: String(a.contribution),
        createdAt: ts,
      };
      state.stats.circlesCreated++;
      trackWallet(state, String(a.organizer));
      break;
    case "MemberJoined":
      if (c && !c.members.includes(String(a.member).toLowerCase())) c.members.push(String(a.member).toLowerCase());
      state.stats.membersJoined++;
      trackWallet(state, String(a.member));
      break;
    case "MemberLeft":
      if (c) c.members = c.members.filter((m) => m !== String(a.member).toLowerCase());
      break;
    case "CircleStarted":
      if (c) c.status = "active";
      if (c && live)
        for (const m of c.members)
          outbox.push(m, `started:${id}`, {
            title: `${c.name} has started`,
            body: `First contribution of $${usdc(BigInt(c.contribution))} is due ${dayName(Number(a.firstDeadline))}.`,
            url: `/c/${id}`,
          });
      break;
    case "CircleCancelled":
      if (c) c.status = "cancelled";
      break;
    case "CircleClosed":
      if (c) c.status = "closed";
      break;
    case "CircleAbandoned":
      if (c) c.status = "abandoned";
      if (c && live)
        for (const m of c.members)
          outbox.push(m, `abandoned:${id}`, {
            title: `${c.name} has ended early`,
            body: "Its stocks couldn't be bought for over two weeks, so the money collected was paid out in USDC and deposits were returned.",
            url: `/c/${id}`,
          });
      break;
    case "RoundPaidInUsdc":
      if (c && live)
        outbox.push(String(a.recipient), `paidusdc:${id}:${a.round}`, {
          title: `Your ${c.name} payout arrived in USDC`,
          body: `$${usdc(a.amount as bigint)} from round ${Number(a.round) + 1}, paid in USDC because the stocks couldn't be bought.`,
          url: `/c/${id}`,
        });
      break;
    case "Contributed":
      state.stats.contributions++;
      state.stats.usdcContributed = addBig(state.stats.usdcContributed, a.amount as bigint);
      break;
    case "RoundPaid": {
      state.stats.roundsPaidOut++;
      state.payouts.push({
        circle: id,
        round: Number(a.round),
        recipient: String(a.recipient).toLowerCase(),
        usdcIn: String(a.usdcIn),
        outs: (a.outs as bigint[]).map(String),
        held: Boolean(a.held),
        tx: String(log.transactionHash),
        ts,
      });
      if (c) {
        c.payouts = [
          ...(c.payouts ?? []),
          {
            round: Number(a.round),
            usdcIn: String(a.usdcIn),
            outs: (a.outs as bigint[]).map(String),
            held: Boolean(a.held),
            ts,
          },
        ].slice(-20);
      }
      state.stats.usdcSwapped = addBig(state.stats.usdcSwapped, a.usdcIn as bigint);
      const round = Number(a.round) + 1;
      const recipient = String(a.recipient).toLowerCase();
      if (c && live) {
        if (a.held)
          outbox.push(recipient, `held:${id}:${a.round}:${log.transactionHash}`, {
            title: `Your ${c.name} payout is waiting for you`,
            body: `Round ${round} was bought into stock and is held until you catch up on missed contributions.`,
            url: `/c/${id}`,
          });
        else
          outbox.push(recipient, `paid:${id}:${a.round}:${log.transactionHash}`, {
            title: `Your ${c.name} payout arrived`,
            body: `$${usdc(a.usdcIn as bigint)} from round ${round} is now in your account as stocks.`,
            url: `/c/${id}`,
          });
        for (const m of c.members)
          if (m !== recipient)
            outbox.push(m, `paidother:${id}:${a.round}:${log.transactionHash}`, {
              title: `${c.name}: round ${round} paid out`,
              body: `The pot went out as stocks. Your next contribution opens now.`,
              url: `/c/${id}`,
            });
      }
      break;
    }
    case "ContributionMissed":
      state.missed.push({
        circle: id,
        round: Number(a.round),
        member: String(a.member).toLowerCase(),
        coveredByDeposit: Boolean(a.coveredByDeposit),
      });
      if (c && live)
        outbox.push(String(a.member), `missed:${id}:${a.round}`, {
          title: a.coveredByDeposit ? `Your deposit covered a missed payment` : `You missed a ${c.name} payment`,
          body: a.coveredByDeposit
            ? `Round ${Number(a.round) + 1} was paid from your security deposit.`
            : `Pay round ${Number(a.round) + 1} to catch up. Your own payout is held until you do.`,
          url: `/c/${id}`,
        });
      break;
    case "GoalCreated":
      state.goals[id] = { id, owner: String(a.owner).toLowerCase(), autosave: false };
      state.stats.goalsCreated++;
      trackWallet(state, String(a.owner));
      break;
    case "AutosaveSet":
    case "AutosaveResumed":
      if (state.goals[id]) state.goals[id].autosave = true;
      if (ev.eventName === "AutosaveSet") state.stats.autosavesSet++;
      break;
    case "AutosavePaused":
    case "AutosaveCancelled":
    case "Withdrawn":
      if (state.goals[id]) state.goals[id].autosave = false;
      break;
    case "Deposited":
      state.stats.vaultDeposits++;
      state.stats.usdcSaved = addBig(state.stats.usdcSaved, a.usdcIn as bigint);
      if (a.autosave && live)
        outbox.push(String(a.owner), `autosave:${id}:${log.transactionHash}`, {
          title: "Autosave done",
          body: `$${usdc(a.usdcIn as bigint)} went into your goal as stocks.`,
          url: `/g/${id}`,
        });
      break;
  }
}

export function usdc(raw: bigint): string {
  return (Number(raw) / 1e6).toFixed(2);
}

function dayName(ts: number): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(ts * 1000),
  );
}
