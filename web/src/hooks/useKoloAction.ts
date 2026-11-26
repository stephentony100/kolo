"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useConfig } from "wagmi";
import { getCallsStatus, waitForCallsStatus } from "wagmi/actions";
import type { TransactionReceipt } from "viem";
import { useKoloWrite } from "./useKoloWrite";
import type { KoloCall } from "@/lib/calls";

export type ActionState = "idle" | "confirming" | "pending" | "done" | "error";

/** write -> wait for inclusion -> refresh every query. One tap from the user's side. */
export function useKoloAction() {
  const { write } = useKoloWrite();
  const config = useConfig();
  const qc = useQueryClient();
  const [state, setState] = useState<ActionState>("idle");
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (calls: KoloCall[]): Promise<readonly TransactionReceipt[] | undefined> => {
      setError(null);
      setState("confirming");
      try {
        const result = await write(calls);
        setState("pending");
        if ("receipts" in result) {
          // sent step by step: every receipt is already in
          const failed = result.receipts.filter((r) => r.status !== "success").length;
          if (failed > 0 || result.receipts.length < calls.length) {
            await qc.invalidateQueries();
            throw new Error(
              result.receipts.length > 1
                ? "Part of this didn't go through. Nothing was lost; check the screen and try the missing step again."
                : "The transaction did not go through. Nothing was charged.",
            );
          }
          setState("done");
          await qc.invalidateQueries();
          return result.receipts;
        }
        const { id } = result;
        let status = await waitForCallsStatus(config, { id, timeout: 120_000 });
        // Wallets that send steps one by one can report "done" once the first step is mined. Wait until every
        // step has a receipt before judging the result (atomic wallets return one receipt for the whole batch).
        for (let i = 0; status.atomic === false && (status.receipts?.length ?? 0) < calls.length && i < 60; i++) {
          await new Promise((r) => setTimeout(r, 1_000));
          status = await getCallsStatus(config, { id });
        }
        if (status.status !== "success") throw new Error("The transaction did not go through. Nothing was charged.");
        // Wallets that can't batch send each step on its own, so one step can fail after earlier ones landed.
        // Never report that as success.
        const receipts = (status.receipts ?? []) as unknown as readonly { status: string | number }[];
        const failed = receipts.filter((r) => r.status !== "success" && r.status !== "0x1" && r.status !== 1).length;
        if (failed > 0) {
          await qc.invalidateQueries();
          throw new Error(
            receipts.length > 1 && failed < receipts.length
              ? "Part of this didn't go through. Nothing was lost; check the screen and try the missing step again."
              : "The transaction did not go through. Nothing was charged.",
          );
        }
        setState("done");
        await qc.invalidateQueries();
        return (status.receipts ?? []) as unknown as readonly TransactionReceipt[];
      } catch (e) {
        setState("error");
        setError(humanError(e));
        return undefined;
      }
    },
    [write, config, qc],
  );

  return { run, state, error, busy: state === "confirming" || state === "pending", reset: () => setState("idle") };
}

function humanError(e: unknown): string {
  const msg = (e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message ?? "";
  if (/reject|denied|cancel/i.test(msg)) return "You cancelled the confirmation. Nothing was sent.";
  if (/exceeds balance|insufficient/i.test(msg)) return "Not enough USDC on Base for this. Add funds and try again.";
  if (/StalePrice|OraclePaused/i.test(msg)) return "Stock prices are paused right now. Try again when the market reopens.";
  if (/IsPaused/.test(msg)) return "New circles and joins are paused for maintenance. Existing circles keep running.";
  if (/CapExceeded/.test(msg)) return "This is above the current launch limit. Try a smaller amount.";
  if (/CircleFull/.test(msg)) return "This circle is full.";
  if (/AlreadyMember/.test(msg)) return "You're already in this circle.";
  if (/AlreadyPaid/.test(msg)) return "You've already paid this round.";
  return msg.split("\n")[0] || "Something went wrong. Try again.";
}
