import { erc20Abi, type Abi, type Address } from "viem";
import { koloCirclesAbi, koloVaultAbi } from "../../shared/src/abis.ts";
import { BASE_MAINNET } from "../../shared/src/addresses.ts";
import { config } from "./config.ts";
import { executorAddress, publicClient, walletClient } from "./chain.ts";
import { decideCircle, dueReminders, stuckRound, type Action, type RoundSnap } from "./decide.ts";
import { basketMinOuts } from "./pricing.ts";
import { usdc } from "./indexer.ts";
import type { Outbox } from "./notify.ts";
import type { State } from "./store.ts";
import { log } from "./log.ts";
import { executorLock } from "./lock.ts";
import { writeRecap, type RecapFacts } from "./recap.ts";
import { STOCKS } from "../../shared/src/stocks.ts";

const C = { address: config.circles, abi: koloCirclesAbi } as const;

/**
 * Send with gas headroom (Aero's fee hook reverts on the bare estimate) and wait for the receipt. Runs under the
 * executor lock so a gas starter sent from an HTTP request never races a keeper transaction for the nonce.
 */
function send(address: Address, abi: Abi, functionName: string, args: readonly unknown[]) {
  return executorLock.run(() => sendUnlocked(address, abi, functionName, args));
}

async function sendUnlocked(address: Address, abi: Abi, functionName: string, args: readonly unknown[]) {
  const gas = await publicClient.estimateContractGas({ address, abi, functionName, args, account: executorAddress } as never);
  const hash = await walletClient.writeContract({
    address,
    abi,
    functionName,
    args,
    gas: (gas * config.gasBufferPct) / 100n,
  } as never);
  // Bounded wait: a transaction stuck in the mempool must not hang the loop (the next tick re-reads state).
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
  if (receipt.status !== "success") throw new Error(`${functionName} reverted (${hash})`);
  return { hash, gasUsed: receipt.gasUsed };
}

function setWaiting(state: State, key: string, reason: string | null, now: number) {
  if (reason === null) delete state.waiting[key];
  else if (state.waiting[key]?.reason !== reason) state.waiting[key] = { reason, since: now };
}

export async function runCircles(state: State, outbox: Outbox, now: number) {
  for (const circle of Object.values(state.circles)) {
    if (circle.status !== "active") continue;
    const id = BigInt(circle.id);
    const c = await publicClient.readContract({ ...C, functionName: "getCircle", args: [id] });
    const rounds: RoundSnap[] = [];
    for (let r = 0; r < c.rounds; r++) {
      const [rd, dl] = await Promise.all([
        publicClient.readContract({ ...C, functionName: "getRound", args: [id, BigInt(r)] }),
        publicClient.readContract({ ...C, functionName: "deadline", args: [id, BigInt(r)] }),
      ]);
      rounds.push({
        executed: rd.executed,
        finalized: rd.finalized,
        pending: rd.pending,
        deadline: Number(dl),
        lastPaidAt: Number(rd.lastPaidAt),
      });
    }
    const snap = { status: Number(c.status), rounds: Number(c.rounds), nextRound: Number(c.nextRound) };

    // Reminders: 24h before each deadline, to members who haven't paid.
    const paidCache = new Map<string, boolean>();
    const paid = (r: number, m: string) => paidCache.get(`${r}:${m}`) ?? false;
    for (let r = 0; r < snap.rounds; r++) {
      if (rounds[r].deadline > now && rounds[r].deadline - now <= 86400) {
        for (const m of circle.members) {
          const p = await publicClient.readContract({ ...C, functionName: "hasPaid", args: [id, BigInt(r), m as Address] });
          paidCache.set(`${r}:${m}`, p);
        }
      }
    }
    for (const d of dueReminders(snap, rounds, paid, circle.members, now)) {
      outbox.push(d.member, `due:${circle.id}:${d.round}`, {
        title: `$${usdc(c.contribution)} for ${circle.name} is due tomorrow`,
        body: `Round ${d.round + 1} closes in under 24 hours. Pay now so your circle stays on track.`,
        url: `/c/${circle.id}`,
      });
    }

    const action = decideCircle(snap, rounds, now);
    const done = action ? await act(state, outbox, circle.id, circle.name, circle.members, c.contribution, action, rounds, now) : false;
    // Escape hatch: only when the normal step failed or had to wait, and a round has been stuck for 14 days
    // past its grace period (e.g. a stock's price feed frozen for good). Pots go out in USDC, deposits back.
    const stuck = stuckRound(snap, rounds, now);
    if (!done && stuck !== null) {
      try {
        const { hash } = await send(config.circles, koloCirclesAbi, "abandonCircle", [id]);
        log("circles", `abandoned circle ${circle.id}: round ${stuck + 1} stuck for 14 days (${hash})`);
        delete state.waiting[`circle:${circle.id}:round:${stuck}`];
      } catch (e) {
        log("circles", `abandon circle ${circle.id}: error: ${(e as Error).message.split("\n")[0]}`);
      }
    }
  }
}

async function act(
  state: State,
  outbox: Outbox,
  idStr: string,
  name: string,
  members: string[],
  contribution: bigint,
  action: Action,
  rounds: RoundSnap[],
  now: number,
): Promise<boolean> {
  const id = BigInt(idStr);
  const key = action.kind === "close" ? `circle:${idStr}:close` : `circle:${idStr}:round:${action.round}`;
  try {
    if (action.kind === "close") {
      const { hash } = await send(config.circles, koloCirclesAbi, "closeCircle", [id]);
      log("circles", `closed circle ${idStr} (${hash})`);
      setWaiting(state, key, null, now);
      return true;
    }
    const [idx, w] = await publicClient.readContract({ ...C, functionName: "getBasket", args: [id] });
    let pot = rounds[action.round].pending;
    if (action.kind === "finalize") {
      // Deposits that will cover unpaid members are added to the pot inside finalizeRound.
      for (const m of members) {
        const p = await publicClient.readContract({ ...C, functionName: "hasPaid", args: [id, BigInt(action.round), m as Address] });
        if (p) continue;
        const mem = await publicClient.readContract({ ...C, functionName: "getMember", args: [id, m as Address] });
        if (mem.deposit >= contribution) pot += contribution;
      }
    }
    const mo = pot === 0n ? { ok: true as const, minOuts: idx.map(() => 0n) } : await basketMinOuts(config.circles, idx, w, pot);
    if (!mo.ok) {
      if (state.waiting[key]?.reason !== mo.reason) log("circles", `circle ${idStr} ${action.kind} round ${action.round + 1}: waiting: ${mo.reason}`);
      setWaiting(state, key, mo.reason, now);
      // Tell the person whose payout is waiting, once per round.
      if (action.kind === "execute") {
        const order = await publicClient.readContract({ ...C, functionName: "getPayoutOrder", args: [id] });
        outbox.push(order[action.round], `waiting:${idStr}:${action.round}`, {
          title: `Your ${name} payout is waiting for the market`,
          body: `${mo.reason} It goes out automatically as soon as it can.`,
          url: `/c/${idStr}`,
        });
      }
      return false;
    }
    const fn = action.kind === "execute" ? "executeRound" : action.kind === "finalize" ? "finalizeRound" : "settleRound";
    const { hash, gasUsed } = await send(config.circles, koloCirclesAbi, fn, [id, action.round, mo.minOuts]);
    log("circles", `${fn} circle ${idStr} round ${action.round + 1}: pot $${usdc(pot)}, gas ${gasUsed} (${hash})`);
    setWaiting(state, key, null, now);
    return true;
  } catch (e) {
    const msg = (e as Error).message.split("\n")[0];
    log("circles", `circle ${idStr} ${action.kind}: error: ${msg}`);
    setWaiting(state, key, `Retrying: ${msg.slice(0, 120)}`, now);
    return false;
  }
}

const V = { address: config.vault, abi: koloVaultAbi } as const;

export async function runAutosaves(state: State, outbox: Outbox, now: number) {
  for (const g of Object.values(state.goals)) {
    if (!g.autosave) continue;
    const id = BigInt(g.id);
    const key = `goal:${g.id}:autosave`;
    try {
      const a = await publicClient.readContract({ ...V, functionName: "getAutosave", args: [id] });
      if (!a.active || now < Number(a.nextDueAt)) continue;
      const owner = g.owner as Address;
      // The vault rejects deposits past the per-goal beta cap; say so instead of retrying forever.
      const [goal, perCap] = await Promise.all([
        publicClient.readContract({ ...V, functionName: "getGoal", args: [id] }),
        publicClient.readContract({ ...V, functionName: "perCap" }),
      ]);
      if (goal.usdcIn + a.amount > perCap) {
        const reason = `This goal has reached the $${usdc(perCap)} beta limit, so autosave has stopped adding to it.`;
        if (state.waiting[key]?.reason !== reason)
          outbox.push(owner, `autosave-cap:${g.id}`, { title: "Goal reached the beta limit", body: reason, url: `/g/${g.id}` });
        setWaiting(state, key, reason, now);
        continue;
      }
      const [bal, allowance] = await Promise.all([
        publicClient.readContract({ address: BASE_MAINNET.USDC, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
        publicClient.readContract({ address: BASE_MAINNET.USDC, abi: erc20Abi, functionName: "allowance", args: [owner, config.vault] }),
      ]);
      if (bal < a.amount || allowance < a.amount) {
        const reason = bal < a.amount ? "Not enough USDC for this autosave." : "Autosave approval used up. Renew it in the app.";
        if (state.waiting[key]?.reason !== reason)
          outbox.push(owner, `autosave-skip:${g.id}:${a.nextDueAt}`, { title: "Autosave skipped", body: reason, url: `/g/${g.id}` });
        setWaiting(state, key, reason, now);
        continue;
      }
      const [idx, w] = await publicClient.readContract({ ...V, functionName: "getBasket", args: [id] });
      const mo = await basketMinOuts(config.vault, idx, w, a.amount);
      if (!mo.ok) {
        setWaiting(state, key, mo.reason, now);
        continue;
      }
      const { hash } = await send(config.vault, koloVaultAbi, "autosaveDeposit", [id, mo.minOuts]);
      log("vault", `autosave goal ${g.id}: $${usdc(a.amount)} (${hash})`);
      setWaiting(state, key, null, now);
    } catch (e) {
      log("vault", `autosave goal ${g.id}: error: ${(e as Error).message.split("\n")[0]}`);
    }
  }
}

const WEEK = 7 * 86400;

/** Once a week per running circle: a short recap of what the pot bought, pushed to every member. */
export async function runRecaps(state: State, outbox: Outbox, now: number) {
  state.recaps ??= {};
  for (const circle of Object.values(state.circles)) {
    if (circle.status !== "active") continue;
    const last = state.recaps[circle.id]?.at ?? circle.createdAt;
    if (now - last < WEEK) continue;
    try {
      const id = BigInt(circle.id);
      const [c, [idx]] = await Promise.all([
        publicClient.readContract({ ...C, functionName: "getCircle", args: [id] }),
        publicClient.readContract({ ...C, functionName: "getBasket", args: [id] }),
      ]);
      if (Number(c.firstDeadline) === 0 || now < Number(c.firstDeadline)) continue; // nothing to recap yet
      const nextRound = Number(c.nextRound);
      const rounds = Number(c.rounds);
      let next: RecapFacts["next"];
      if (nextRound < rounds) {
        const dl = await publicClient.readContract({ ...C, functionName: "deadline", args: [id, BigInt(nextRound)] });
        let paid = 0;
        for (const m of circle.members) {
          if (await publicClient.readContract({ ...C, functionName: "hasPaid", args: [id, BigInt(nextRound), m as Address] })) paid++;
        }
        next = { round: nextRound + 1, dueDay: dayLabel(Number(dl)), paid };
      }
      const facts: RecapFacts = {
        circleName: circle.name,
        contribution: Number(c.contribution) / 1e6,
        members: circle.members.length,
        rounds,
        payouts: (circle.payouts ?? [])
          .filter((p) => now - p.ts < WEEK)
          .map((p) => ({
            round: p.round + 1,
            position: p.round + 1,
            usd: Number(p.usdcIn) / 1e6,
            bought: idx.map((s, i) => ({ ticker: STOCKS[s].ticker, shares: Number(p.outs[i] ?? 0) / 1e8 })),
            held: p.held,
          })),
        next,
        finished: nextRound >= rounds,
      };
      const recap = await writeRecap(facts);
      state.recaps[circle.id] = { ...recap, at: now };
      log("recap", `circle ${circle.id} (${recap.ai ? "AI" : "template"}): ${recap.text}`);
      for (const m of circle.members) {
        outbox.push(m, `recap:${circle.id}:${Math.floor(now / WEEK)}`, {
          title: `Your week in ${circle.name}`,
          body: recap.text.length > 180 ? recap.text.slice(0, 177) + "…" : recap.text,
          url: `/c/${circle.id}`,
        });
      }
    } catch (e) {
      log("recap", `circle ${circle.id}: ${(e as Error).message.split("\n")[0]}`);
    }
  }
}

function dayLabel(ts: number): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(ts * 1000),
  );
}
