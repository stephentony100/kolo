// Gas starter, onchain side: reads the facts, asks gas.ts, sends the ETH from the executor. Stopgap while the CDP
// paymaster is off: the web app asks once per session for a signed-in user who holds USDC but no ETH.
import { erc20Abi, formatEther, keccak256, type Address, type Hex } from "viem";
import { BASE_MAINNET } from "../../shared/src/addresses.ts";
import { config } from "./config.ts";
import { dataSuffix, executorAddress, publicClient, walletClient } from "./chain.ts";
import { decideGasStarter, forgetGasStarter, isRevert, lastSentAt, recordGasStarter, sentLast24h, type GasDecision, type GasRules } from "./gas.ts";
import { executorLock } from "./lock.ts";
import type { State } from "./store.ts";
import { log } from "./log.ts";

export type GasResult =
  | Exclude<GasDecision, { status: "send" }>
  | { status: "sent"; tx: Hex }
  /** Broadcast, but no receipt within the bounded wait. Recorded as sent, so it is never sent twice. */
  | { status: "pending"; tx: Hex }
  | { status: "busy" }
  | { status: "failed" };

export type GasStarter = (address: Address) => Promise<GasResult>;

/** Requests waiting on the executor lock beyond this get "busy" instead of queueing. */
const MAX_QUEUE = 4;

export function createGasStarter(opts: {
  getState: () => State;
  save: () => void;
  rules?: GasRules;
  /** Called when a starter is refused to protect the executor's reserve (operator alert). */
  onLowReserve: (executorWei: bigint) => void;
  onSent: () => void;
}): GasStarter {
  const rules = opts.rules ?? config.gasStarter;
  const inFlight = new Set<string>();

  async function facts(address: Address) {
    const [usdc, eth] = await Promise.all([
      publicClient.readContract({ address: BASE_MAINNET.USDC, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
      publicClient.getBalance({ address }),
    ]);
    const g = opts.getState().gas;
    const now = Math.floor(Date.now() / 1000);
    return { usdc, eth, lastSentAt: lastSentAt(g, address), sentLast24h: sentLast24h(g, now), now };
  }

  /** Runs under the executor lock: re-check, sign, record, then broadcast. */
  async function sendLocked(address: Address, a: string): Promise<GasResult> {
    // Re-check inside the lock: another request (or a keeper transaction) may have changed things.
    const f = await facts(address);
    // ERC-8021 suffix on a plain transfer: an address with no code ignores calldata, and Coinbase Smart Wallet's
    // payable fallback accepts it. If the recipient would reject calldata (estimate reverts), send it bare; if it
    // rejects the transfer outright, refuse (gas: null).
    let data: Hex | undefined = dataSuffix;
    let gas: bigint | null;
    try {
      gas = await publicClient.estimateGas({ account: executorAddress, to: address, value: rules.amountWei, data });
    } catch (e) {
      // Only a revert means the recipient refuses; anything else (RPC hiccup) fails the request so the user can retry.
      if (!isRevert(e)) throw e;
      data = undefined;
      gas = await publicClient
        .estimateGas({ account: executorAddress, to: address, value: rules.amountWei })
        .catch((e2) => {
          if (isRevert(e2)) return null;
          throw e2;
        });
    }
    const [executorWei, fees] = await Promise.all([
      publicClient.getBalance({ address: executorAddress, blockTag: "pending" }),
      publicClient.estimateFeesPerGas(),
    ]);
    const d = decideGasStarter({ ...f, gas, executorWei, feeWei: (gas ?? 0n) * (fees.maxFeePerGas ?? 0n) }, rules);
    if (d.status !== "send") {
      if (d.status === "unavailable" && d.reason === "low_reserve") {
        log("gas", `starter for ${a} refused: executor has ${formatEther(executorWei)} ETH, reserve is ${formatEther(rules.reserveWei)}`);
        opts.onLowReserve(executorWei);
      }
      if (d.status === "not_eligible" && d.reason === "unsupported_wallet") log("gas", `starter for ${a} refused: transfer gas ${gas ?? "reverts"}`);
      return d;
    }

    // Sign first and record the hash before anything is broadcast: if the broadcast throws (or the process dies)
    // after reaching the network, the ledger already has it, so a retry can never send twice. Nothing is recorded
    // if preparing or signing fails, because nothing left the agent.
    const request = await walletClient.prepareTransactionRequest({
      to: address,
      value: rules.amountWei,
      gas: (gas! * 120n) / 100n,
      data,
    } as never);
    const raw = await walletClient.signTransaction(request as never);
    const hash = keccak256(raw);
    const state = opts.getState();
    recordGasStarter(state.gas, a, hash, rules.amountWei, f.now, rules.cooldownS);
    opts.save();
    try {
      await walletClient.sendRawTransaction({ serializedTransaction: raw });
    } catch (e) {
      // May or may not have reached the network: keep the record (the cooldown is the safe side).
      log("gas", `starter for ${a} broadcast error (${hash}), kept as sent: ${firstLine(e)}`);
      return { status: "failed" };
    }
    try {
      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
      if (receipt.status !== "success") {
        // Reverted: no ETH moved, so don't lock the user out for the whole cooldown.
        forgetGasStarter(opts.getState().gas, a, hash);
        opts.save();
        log("gas", `starter for ${a} reverted (${hash}), cleared from the ledger`);
        return { status: "failed" };
      }
    } catch (e) {
      log("gas", `starter for ${a} has no receipt yet (${hash}): ${firstLine(e)}`);
      return { status: "pending", tx: hash };
    }
    log("gas", `sent ${formatEther(rules.amountWei)} ETH to ${a}${data ? "" : " (no suffix)"} (${hash})`);
    opts.onSent();
    return { status: "sent", tx: hash };
  }

  return async function request(address) {
    const a = address.toLowerCase();
    if (inFlight.has(a) || executorLock.pending >= MAX_QUEUE) return { status: "busy" };
    inFlight.add(a);
    try {
      // Cheap pre-check before queueing on the executor: most requests stop here.
      const pre = decideGasStarter(await facts(address), rules);
      if (pre.status !== "send") return pre;
      // Checked again right before queueing (no await in between): the pre-check above awaited.
      if (executorLock.pending >= MAX_QUEUE) return { status: "busy" };
      return await executorLock.run(() => sendLocked(address, a));
    } catch (e) {
      log("gas", `starter for ${a}: error: ${firstLine(e)}`);
      return { status: "failed" };
    } finally {
      inFlight.delete(a);
    }
  };
}

function firstLine(e: unknown): string {
  return String((e as Error)?.message ?? e).split("\n")[0];
}
