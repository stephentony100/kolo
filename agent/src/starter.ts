// Gas starter, onchain side: reads the facts, asks gas.ts, sends the ETH from the executor. Stopgap while the CDP
// paymaster is off: the web app asks once per session for a signed-in user who holds USDC but no ETH.
import { erc20Abi, formatEther, type Address, type Hex } from "viem";
import { BASE_MAINNET } from "../../shared/src/addresses.ts";
import { config } from "./config.ts";
import { dataSuffix, executorAddress, publicClient, walletClient } from "./chain.ts";
import { decideGasStarter, lastSentAt, recordGasStarter, sentLast24h, type GasDecision, type GasRules } from "./gas.ts";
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

  return async function request(address) {
    const a = address.toLowerCase();
    if (inFlight.has(a) || executorLock.pending >= MAX_QUEUE) return { status: "busy" };
    inFlight.add(a);
    try {
      // Cheap pre-check before queueing on the executor: most requests stop here.
      const pre = decideGasStarter(await facts(address), rules);
      if (pre.status !== "send") return pre;

      return await executorLock.run(async (): Promise<GasResult> => {
        // Re-check inside the lock: another request (or a keeper transaction) may have changed things.
        const f = await facts(address);
        // ERC-8021 suffix on a plain transfer: an address with no code ignores calldata, and Coinbase Smart Wallet's
        // payable fallback accepts it. If the recipient would reject calldata (estimate reverts), send it bare.
        let withSuffix = true;
        let gas: bigint;
        try {
          gas = await publicClient.estimateGas({ account: executorAddress, to: address, value: rules.amountWei, data: dataSuffix });
        } catch {
          withSuffix = false;
          gas = await publicClient.estimateGas({ account: executorAddress, to: address, value: rules.amountWei });
        }
        const [executorWei, fees] = await Promise.all([publicClient.getBalance({ address: executorAddress }), publicClient.estimateFeesPerGas()]);
        const d = decideGasStarter({ ...f, executorWei, feeWei: gas * (fees.maxFeePerGas ?? 0n) }, rules);
        if (d.status !== "send") {
          if (d.status === "unavailable" && d.reason === "low_reserve") {
            log("gas", `starter for ${a} refused: executor has ${formatEther(executorWei)} ETH, reserve is ${formatEther(rules.reserveWei)}`);
            opts.onLowReserve(executorWei);
          }
          return d;
        }

        const hash = await walletClient.sendTransaction({
          to: address,
          value: rules.amountWei,
          gas: (gas * 120n) / 100n,
          ...(withSuffix ? {} : { dataSuffix: "0x" }),
        } as never);
        // Record before waiting, so a slow receipt can never lead to a second send to the same address.
        const state = opts.getState();
        recordGasStarter(state.gas, a, hash, rules.amountWei, f.now, rules.cooldownS);
        opts.save();
        try {
          const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
          if (receipt.status !== "success") {
            log("gas", `starter for ${a} reverted (${hash})`);
            return { status: "failed" };
          }
        } catch (e) {
          log("gas", `starter for ${a} has no receipt yet (${hash}): ${(e as Error).message.split("\n")[0]}`);
          return { status: "pending", tx: hash };
        }
        log("gas", `sent ${formatEther(rules.amountWei)} ETH to ${a}${withSuffix ? "" : " (no suffix)"} (${hash})`);
        opts.onSent();
        return { status: "sent", tx: hash };
      });
    } catch (e) {
      log("gas", `starter for ${a}: error: ${(e as Error).message.split("\n")[0]}`);
      return { status: "failed" };
    } finally {
      inFlight.delete(a);
    }
  };
}
