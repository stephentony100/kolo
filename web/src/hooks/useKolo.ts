"use client";

import { useQuery } from "@tanstack/react-query";
import { useBlock, usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { erc20Abi, getAddress, parseAbi, parseAbiItem, type Address, type Hex, type PublicClient } from "viem";
import { koloCirclesAbi, stockByToken, STOCKS, type Stock } from "@kolo/shared";
import { AGENT_URL, agentFetch, CONTRACTS } from "@/lib/chain";
import { getLogsChunked } from "@/lib/logs";

const multiplierAbi = parseAbi(["function uiMultiplier() view returns (uint256)"]);

/** Chain time (seconds). On the local fork this can run ahead of the wall clock after a warp. */
export function useChainNow(): number {
  const { data } = useBlock({ watch: true, query: { refetchInterval: 5_000 } });
  return data ? Number(data.timestamp) : Math.floor(Date.now() / 1000);
}

export function useUsdcBalance(address?: Address) {
  return useReadContract({
    address: CONTRACTS.usdc,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    // Keeps polling in a background tab, so USDC sent from an exchange tab is already showing on return.
    query: { enabled: Boolean(address), refetchInterval: 4_000, refetchIntervalInBackground: true },
  });
}

export type StockQuote = Stock & {
  index: number;
  price?: bigint;
  updatedAt?: number;
  fresh: boolean;
  oraclePaused: boolean;
  multiplier?: bigint;
};

/** NAV price + freshness for every stock in the contract's fixed list (index = onchain stock index). */
export function useStocks() {
  const count = STOCKS.length;
  const { data, isLoading } = useReadContracts({
    contracts: [
      ...Array.from({ length: count }, (_, i) => ({
        address: CONTRACTS.circles,
        abi: koloCirclesAbi,
        functionName: "stock" as const,
        args: [BigInt(i)] as const,
      })),
      ...Array.from({ length: count }, (_, i) => ({
        address: CONTRACTS.circles,
        abi: koloCirclesAbi,
        functionName: "priceStatus" as const,
        args: [BigInt(i)] as const,
      })),
      ...STOCKS.map((s) => ({ address: s.token, abi: multiplierAbi, functionName: "uiMultiplier" as const })),
    ],
    query: { refetchInterval: 30_000 },
  });

  const quotes: StockQuote[] = Array.from({ length: count }, (_, i) => {
    const onchain = data?.[i]?.result as readonly [Address, Address, number, number, number] | undefined;
    const meta = (onchain && stockByToken(onchain[0])) || STOCKS[i];
    const ps = data?.[count + i]?.result as readonly [bigint, bigint, boolean, boolean] | undefined;
    const mIdx = STOCKS.findIndex((s) => s.token === meta.token);
    return {
      ...meta,
      index: i,
      price: ps?.[0],
      updatedAt: ps ? Number(ps[1]) : undefined,
      fresh: ps?.[2] ?? false,
      oraclePaused: ps?.[3] ?? false,
      multiplier: data?.[2 * count + mIdx]?.result as bigint | undefined,
    };
  });
  return { quotes, isLoading };
}

export type CircleView = {
  id: bigint;
  name: string;
  organizer: Address;
  contribution: bigint;
  period: number;
  maxMembers: number;
  depositRounds: number;
  memberCount: number;
  rounds: number;
  nextRound: number;
  status: number; // 0 NONE 1 OPEN 2 ACTIVE 3 CLOSED 4 CANCELLED
  firstDeadline: number;
  usdcHeld: bigint;
  basket: { stockIdx: number; weightBps: number }[];
  members: Address[];
  order: Address[];
};

export const STATUS = { NONE: 0, OPEN: 1, ACTIVE: 2, CLOSED: 3, CANCELLED: 4, ABANDONED: 5 } as const;

export function useCircle(id?: bigint) {
  const enabled = id !== undefined;
  const base = { address: CONTRACTS.circles, abi: koloCirclesAbi } as const;
  const q = useReadContracts({
    contracts: enabled
      ? [
          { ...base, functionName: "getCircle", args: [id] },
          { ...base, functionName: "getBasket", args: [id] },
          { ...base, functionName: "getMembers", args: [id] },
          { ...base, functionName: "getPayoutOrder", args: [id] },
          { ...base, functionName: "circleName", args: [id] },
        ]
      : [],
    query: { enabled, refetchInterval: 6_000 },
  });

  let circle: CircleView | undefined;
  const c = q.data?.[0]?.result as
    | {
        organizer: Address;
        contribution: bigint;
        period: number;
        maxMembers: number;
        depositRounds: number;
        memberCount: number;
        rounds: number;
        nextRound: number;
        status: number;
        firstDeadline: number;
        usdcHeld: bigint;
      }
    | undefined;
  if (enabled && c && c.status !== STATUS.NONE) {
    const [idx, w] = (q.data?.[1]?.result as readonly [readonly number[], readonly number[]]) ?? [[], []];
    circle = {
      id: id!,
      name: (q.data?.[4]?.result as string | undefined) || `Circle #${id}`,
      organizer: c.organizer,
      contribution: c.contribution,
      period: Number(c.period),
      maxMembers: Number(c.maxMembers),
      depositRounds: Number(c.depositRounds),
      memberCount: Number(c.memberCount),
      rounds: Number(c.rounds),
      nextRound: Number(c.nextRound),
      status: Number(c.status),
      firstDeadline: Number(c.firstDeadline),
      usdcHeld: c.usdcHeld,
      basket: idx.map((s, i) => ({ stockIdx: Number(s), weightBps: Number(w[i]) })),
      members: [...((q.data?.[2]?.result as readonly Address[]) ?? [])],
      order: [...((q.data?.[3]?.result as readonly Address[]) ?? [])],
    };
  }
  return { circle, isLoading: q.isLoading, notFound: enabled && !q.isLoading && !circle, refetch: q.refetch };
}

export type MemberState = { isMember: boolean; owed: number; missed: number; paidMask: number; deposit: bigint };
export type RoundState = { executed: boolean; finalized: boolean; pending: bigint; lastPaidAt: number };

/** Member records for everyone + round records, for the rounds timeline and "who's paid" grid. */
export function useCircleDetail(circle?: CircleView) {
  const base = { address: CONTRACTS.circles, abi: koloCirclesAbi } as const;
  const roundsCount = circle ? Math.max(circle.rounds, circle.memberCount) : 0;
  const q = useReadContracts({
    contracts: circle
      ? [
          ...circle.members.map((m) => ({ ...base, functionName: "getMember" as const, args: [circle.id, m] as const })),
          ...Array.from({ length: roundsCount }, (_, r) => ({
            ...base,
            functionName: "getRound" as const,
            args: [circle.id, BigInt(r)] as const,
          })),
          ...Array.from({ length: roundsCount }, (_, r) => ({
            ...base,
            functionName: "deadline" as const,
            args: [circle.id, BigInt(r)] as const,
          })),
        ]
      : [],
    query: { enabled: Boolean(circle), refetchInterval: 6_000 },
  });
  const n = circle?.members.length ?? 0;
  const members = new Map<Address, MemberState>();
  circle?.members.forEach((m, i) => {
    const r = q.data?.[i]?.result as
      | { isMember: boolean; owed: number; missed: number; paidMask: number; deposit: bigint }
      | undefined;
    if (r)
      members.set(m, {
        isMember: r.isMember,
        owed: Number(r.owed),
        missed: Number(r.missed),
        paidMask: Number(r.paidMask),
        deposit: r.deposit,
      });
  });
  const rounds: (RoundState & { deadline: number })[] = Array.from({ length: roundsCount }, (_, r) => {
    const rd = q.data?.[n + r]?.result as
      | { executed: boolean; finalized: boolean; pending: bigint; lastPaidAt: number }
      | undefined;
    const dl = q.data?.[n + roundsCount + r]?.result as bigint | undefined;
    return {
      executed: rd?.executed ?? false,
      finalized: rd?.finalized ?? false,
      pending: rd?.pending ?? 0n,
      lastPaidAt: Number(rd?.lastPaidAt ?? 0),
      deadline: Number(dl ?? 0),
    };
  });
  return { members, rounds, refetch: q.refetch, isLoading: q.isLoading };
}

const joinedEvent = parseAbiItem("event MemberJoined(uint256 indexed id, address indexed member, uint256 deposit)");
const paidEvent = parseAbiItem(
  "event RoundPaid(uint256 indexed id, uint256 indexed round, address indexed recipient, uint256 usdcIn, uint256[] outs, bool held)",
);

/** Circles the user has joined: from the agent's index, falling back to MemberJoined logs if it is unreachable. */
export function useMyCircleIds(address?: Address) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["myCircles", address, CONTRACTS.circles],
    enabled: Boolean(address && client),
    refetchInterval: 10_000,
    queryFn: async () => {
      if (AGENT_URL) {
        try {
          const r = await agentFetch(`/circles?member=${address}`);
          if (r.ok) return ((await r.json()).ids as string[]).map((x) => BigInt(x));
        } catch {}
      }
      const logs = await getLogsChunked(client as PublicClient, {
        address: CONTRACTS.circles,
        event: joinedEvent,
        args: { member: address },
      });
      return [...new Set(logs.map((l) => l.args.id!))].sort((a, b) => Number(b - a));
    },
  });
}

/** A payout as the agent serves it: amounts as decimal strings, addresses lowercase. */
type AgentPayout = { id?: string; round: number; recipient: string; usdcIn: string; outs: string[]; held: boolean; tx: string; ts: number };

function fromAgent(p: AgentPayout) {
  return {
    round: p.round,
    recipient: getAddress(p.recipient),
    usdcIn: BigInt(p.usdcIn),
    outs: p.outs.map((x) => BigInt(x)),
    held: p.held,
    tx: p.tx as Hex,
  };
}

/** Payout history for a circle, with tx hashes for Basescan links: from the agent's index, falling back to RoundPaid logs. */
export function usePayouts(id?: bigint) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["payouts", id?.toString(), CONTRACTS.circles],
    enabled: Boolean(id !== undefined && client),
    refetchInterval: 10_000,
    queryFn: async () => {
      if (AGENT_URL) {
        try {
          const r = await agentFetch(`/payouts?circle=${id}`);
          if (r.ok) return ((await r.json()).payouts as AgentPayout[]).map(fromAgent);
        } catch {}
      }
      const logs = await getLogsChunked(client as PublicClient, {
        address: CONTRACTS.circles,
        event: paidEvent,
        args: { id },
      });
      return logs.map((l) => ({
        round: Number(l.args.round),
        recipient: l.args.recipient!,
        usdcIn: l.args.usdcIn!,
        outs: [...(l.args.outs ?? [])],
        held: l.args.held!,
        tx: l.transactionHash,
      }));
    },
  });
}

/** The latest payouts across every circle, newest first, with block times. Read-only (public stats page). */
export function useRecentPayouts(limit = 8) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["recentPayouts", limit, CONTRACTS.circles],
    enabled: Boolean(client),
    refetchInterval: 30_000,
    queryFn: async () => {
      if (AGENT_URL) {
        try {
          const r = await agentFetch(`/payouts/recent?limit=${limit}`);
          if (r.ok)
            return ((await r.json()).payouts as AgentPayout[]).map((p) => ({
              id: BigInt(p.id!),
              ...fromAgent(p),
              ts: p.ts as number | undefined,
            }));
        } catch {}
      }
      const logs = await getLogsChunked(client as PublicClient, { address: CONTRACTS.circles, event: paidEvent });
      const recent = logs.slice(-limit).reverse();
      const blocks = [...new Set(recent.map((l) => l.blockNumber))];
      const times = new Map(
        await Promise.all(
          blocks.map(async (n) => [n, Number((await client!.getBlock({ blockNumber: n })).timestamp)] as const),
        ),
      );
      return recent.map((l) => ({
        id: l.args.id!,
        round: Number(l.args.round),
        recipient: l.args.recipient!,
        usdcIn: l.args.usdcIn!,
        outs: [...(l.args.outs ?? [])],
        held: l.args.held!,
        tx: l.transactionHash,
        ts: times.get(l.blockNumber),
      }));
    },
  });
}

const missedEvent = parseAbiItem(
  "event ContributionMissed(uint256 indexed id, uint256 indexed round, address indexed member, bool coveredByDeposit)",
);

/** Rounds members didn't pay by the end of the grace period, and whether their deposit covered it: agent first, then logs. Read-only. */
export function useMissedContributions(id?: bigint) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["missed", id?.toString(), CONTRACTS.circles],
    enabled: Boolean(id !== undefined && client),
    refetchInterval: 15_000,
    queryFn: async () => {
      if (AGENT_URL) {
        try {
          const r = await agentFetch(`/missed?circle=${id}`);
          if (r.ok)
            return ((await r.json()).missed as { round: number; member: string; coveredByDeposit: boolean }[]).map((m) => ({
              round: m.round,
              member: getAddress(m.member),
              covered: m.coveredByDeposit,
            }));
        } catch {}
      }
      const logs = await getLogsChunked(client as PublicClient, {
        address: CONTRACTS.circles,
        event: missedEvent,
        args: { id },
      });
      return logs.map((l) => ({ round: Number(l.args.round), member: l.args.member!, covered: l.args.coveredByDeposit! }));
    },
  });
}

/** Stock tokens in the user's own wallet (payouts land here). */
export function useMyStocks(address?: Address) {
  const q = useReadContracts({
    contracts: address
      ? STOCKS.map((s) => ({ address: s.token, abi: erc20Abi, functionName: "balanceOf" as const, args: [address] as const }))
      : [],
    query: { enabled: Boolean(address), refetchInterval: 8_000 },
  });
  const items = STOCKS.map((s, i) => ({ token: s.token, raw: (q.data?.[i]?.result as bigint | undefined) ?? 0n }));
  return { items, loaded: q.isSuccess };
}

/** Onboarding/eligibility acknowledgement, per device. */
export const ONBOARDED_KEY = "kolo.onboarded.v1";
export function isOnboarded(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(ONBOARDED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Why a round's payout is waiting (e.g. market closed), as reported by the agent. */
export function useWaitingReason(key?: string) {
  return useQuery({
    queryKey: ["waiting", key],
    enabled: Boolean(key && AGENT_URL),
    refetchInterval: 30_000,
    queryFn: async () => {
      const r = await agentFetch(`/status?key=${encodeURIComponent(key!)}`);
      return ((await r.json()).waiting as { reason: string; since: number } | null) ?? null;
    },
  });
}

/** Payouts the circles contract couldn't push to this address, per token (USDC + stocks). */
export function useClaimables(address?: Address) {
  const tokens = [CONTRACTS.usdc, ...STOCKS.map((s) => s.token)] as Address[];
  const q = useReadContracts({
    contracts: address
      ? tokens.map((t) => ({ address: CONTRACTS.circles, abi: koloCirclesAbi, functionName: "claimable" as const, args: [address, t] as const }))
      : [],
    query: { enabled: Boolean(address), refetchInterval: 15_000 },
  });
  return tokens.map((t, i) => ({ token: t, amount: (q.data?.[i]?.result as bigint | undefined) ?? 0n })).filter((x) => x.amount > 0n);
}

/** The agent's latest weekly recap for a circle (Claude-written or a plain template). */
export function useRecap(id?: bigint) {
  return useQuery({
    queryKey: ["recap", id?.toString()],
    enabled: Boolean(id !== undefined && AGENT_URL),
    refetchInterval: 60_000,
    queryFn: async () => {
      const r = await agentFetch(`/recap?circle=${id}`);
      return ((await r.json()).recap as { text: string; ai: boolean; at: number } | null) ?? null;
    },
  });
}
