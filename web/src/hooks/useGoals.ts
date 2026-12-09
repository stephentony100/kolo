"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { erc20Abi, parseAbiItem, type Address, type PublicClient } from "viem";
import { basketMinOuts, koloVaultAbi, type MinOuts } from "@kolo/shared";
import { AGENT_URL, agentFetch, CONTRACTS } from "@/lib/chain";
import { getLogsChunked } from "@/lib/logs";

const V = { address: CONTRACTS.vault, abi: koloVaultAbi } as const;

export type GoalView = {
  id: bigint;
  owner: Address;
  unlockTime: number;
  closed: boolean;
  usdcIn: bigint;
  targetShares: bigint;
  basket: { stockIdx: number; weightBps: number }[];
  balances: bigint[]; // raw, aligned with basket
  sharesUI: bigint[]; // UI units (8 dp), aligned with basket
  autosave: { amount: bigint; period: number; nextDueAt: number; active: boolean };
};

export function useGoal(id?: bigint) {
  const enabled = id !== undefined;
  const q = useReadContracts({
    contracts: enabled
      ? [
          { ...V, functionName: "getGoal", args: [id] },
          { ...V, functionName: "getBasket", args: [id] },
          { ...V, functionName: "balances", args: [id] },
          { ...V, functionName: "sharesUI", args: [id] },
          { ...V, functionName: "getAutosave", args: [id] },
        ]
      : [],
    query: { enabled, refetchInterval: 6_000 },
  });
  const g = q.data?.[0]?.result as
    | { owner: Address; unlockTime: number; closed: boolean; usdcIn: bigint; targetShares: bigint }
    | undefined;
  let goal: GoalView | undefined;
  if (enabled && g && g.owner !== "0x0000000000000000000000000000000000000000") {
    const [idx, w] = (q.data?.[1]?.result as readonly [readonly number[], readonly number[]]) ?? [[], []];
    const a = q.data?.[4]?.result as { amount: bigint; period: number; nextDueAt: number; active: boolean } | undefined;
    goal = {
      id: id!,
      owner: g.owner,
      unlockTime: Number(g.unlockTime),
      closed: g.closed,
      usdcIn: g.usdcIn,
      targetShares: g.targetShares,
      basket: idx.map((s, i) => ({ stockIdx: Number(s), weightBps: Number(w[i]) })),
      balances: [...((q.data?.[2]?.result as readonly bigint[]) ?? [])],
      sharesUI: [...((q.data?.[3]?.result as readonly bigint[]) ?? [])],
      autosave: {
        amount: a?.amount ?? 0n,
        period: Number(a?.period ?? 0),
        nextDueAt: Number(a?.nextDueAt ?? 0),
        active: a?.active ?? false,
      },
    };
  }
  return { goal, isLoading: q.isLoading, notFound: enabled && !q.isLoading && !goal, refetch: q.refetch };
}

/** Several goals at once (home screen list + total value). */
export function useGoals(ids: readonly bigint[]) {
  const q = useReadContracts({
    contracts: ids.flatMap((id) => [
      { ...V, functionName: "getGoal" as const, args: [id] as const },
      { ...V, functionName: "getBasket" as const, args: [id] as const },
      { ...V, functionName: "balances" as const, args: [id] as const },
      { ...V, functionName: "sharesUI" as const, args: [id] as const },
      { ...V, functionName: "getAutosave" as const, args: [id] as const },
    ]),
    query: { enabled: ids.length > 0, refetchInterval: 8_000 },
  });
  const goals: GoalView[] = [];
  ids.forEach((id, k) => {
    const g = q.data?.[k * 5]?.result as GoalView & { unlockTime: number } | undefined;
    if (!g) return;
    const [idx, w] = (q.data?.[k * 5 + 1]?.result as readonly [readonly number[], readonly number[]]) ?? [[], []];
    const a = q.data?.[k * 5 + 4]?.result as GoalView["autosave"] | undefined;
    goals.push({
      id,
      owner: g.owner,
      unlockTime: Number(g.unlockTime),
      closed: g.closed,
      usdcIn: g.usdcIn,
      targetShares: g.targetShares,
      basket: idx.map((s, i) => ({ stockIdx: Number(s), weightBps: Number(w[i]) })),
      balances: [...((q.data?.[k * 5 + 2]?.result as readonly bigint[]) ?? [])],
      sharesUI: [...((q.data?.[k * 5 + 3]?.result as readonly bigint[]) ?? [])],
      autosave: {
        amount: a?.amount ?? 0n,
        period: Number(a?.period ?? 0),
        nextDueAt: Number(a?.nextDueAt ?? 0),
        active: a?.active ?? false,
      },
    });
  });
  return { goals, loaded: ids.length === 0 || q.isSuccess };
}

const goalCreated = parseAbiItem(
  "event GoalCreated(uint256 indexed id, address indexed owner, uint8[] stockIdx, uint16[] weightsBps, uint256 targetShares, uint256 unlockTime)",
);

/** The person's goals: from the agent's index, falling back to GoalCreated logs if it is unreachable. */
export function useMyGoalIds(owner?: Address) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["myGoals", owner, CONTRACTS.vault],
    enabled: Boolean(owner && client),
    refetchInterval: 10_000,
    queryFn: async () => {
      if (AGENT_URL) {
        try {
          const r = await agentFetch(`/goals?owner=${owner}`);
          if (r.ok) return ((await r.json()).ids as string[]).map((x) => BigInt(x));
        } catch {}
      }
      const logs = await getLogsChunked(client as PublicClient, { address: CONTRACTS.vault, event: goalCreated, args: { owner } });
      return logs.map((l) => l.args.id!).sort((a, b) => Number(b - a));
    },
  });
}

export function useVaultLimits() {
  const q = useReadContracts({
    contracts: [
      { ...V, functionName: "perCap" },
      { ...V, functionName: "globalCap" },
      { ...V, functionName: "totalUsdcIn" },
      { ...V, functionName: "paused" },
    ],
    query: { refetchInterval: 30_000 },
  });
  return {
    perCap: q.data?.[0]?.result as bigint | undefined,
    globalCap: q.data?.[1]?.result as bigint | undefined,
    totalUsdcIn: q.data?.[2]?.result as bigint | undefined,
    paused: q.data?.[3]?.result as boolean | undefined,
  };
}

export function useVaultAllowance(owner?: Address) {
  return useReadContract({
    address: CONTRACTS.usdc,
    abi: erc20Abi,
    functionName: "allowance",
    args: owner ? [owner, CONTRACTS.vault] : undefined,
    query: { enabled: Boolean(owner), refetchInterval: 8_000 },
  });
}

/**
 * Live minOuts for a manual deposit, built exactly like the agent's (shared NAV-aware quote).
 * Refreshed every 15s so a quote is never more than a few blocks old when the person taps.
 */
export function useDepositQuote(basket: { stockIdx: number; weightBps: number }[] | undefined, amount: bigint) {
  const client = usePublicClient();
  return useQuery<MinOuts>({
    queryKey: ["depositQuote", basket?.map((b) => `${b.stockIdx}:${b.weightBps}`).join(","), amount.toString()],
    enabled: Boolean(client && basket && basket.length > 0 && amount > 0n),
    refetchInterval: 15_000,
    queryFn: () =>
      basketMinOuts(
        client as PublicClient,
        CONTRACTS.vault,
        basket!.map((b) => b.stockIdx),
        basket!.map((b) => b.weightBps),
        amount,
      ),
  });
}
