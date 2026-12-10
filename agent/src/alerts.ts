// Operator alerts: the agent watching itself. If it stops, runs out of gas money, or keeps failing, payouts
// silently wait, so someone has to hear about it. The decision logic is pure (test/alerts.test.ts).
import { formatEther } from "viem";
import { log } from "./log.ts";

export type Health = {
  startedAt: number; // wall clock, ms
  lastTickAt?: number; // wall clock, ms, last tick that completed
  consecutiveFailures: number;
  lastError?: string;
  executorWei?: bigint;
  /** Set when a gas starter was refused to protect the executor's reserve (the executor balance then); cleared on top-up. */
  gasStarterLowReserve?: bigint;
};

export type Alert = { key: string; level: "warning" | "critical"; text: string };

export type AlertOptions = {
  tickSeconds: number;
  lowGasWei: bigint;
  /** A job retrying on errors (not just waiting for the market) for longer than this is reported. */
  stuckSeconds: number;
};

const FAILURES_BEFORE_ALERT = 3;

/** True when the loop has stopped completing ticks (hung or crashing). */
export function isStale(h: Health, nowMs: number, tickSeconds: number): boolean {
  const since = h.lastTickAt ?? h.startedAt;
  return nowMs - since > Math.max(5 * tickSeconds, 120) * 1000;
}

export function evaluate(
  h: Health,
  waiting: Record<string, { reason: string; since: number }>,
  chainNow: number,
  nowMs: number,
  o: AlertOptions,
): Alert[] {
  const out: Alert[] = [];
  if (h.executorWei !== undefined && h.executorWei < o.lowGasWei) {
    out.push({
      key: "low-gas",
      level: h.executorWei < o.lowGasWei / 4n ? "critical" : "warning",
      text: `Executor wallet is low on gas: ${formatEther(h.executorWei)} ETH left. Top it up or payouts and autosaves will stop.`,
    });
  }
  if (h.gasStarterLowReserve !== undefined) {
    out.push({
      key: "gas-starter-reserve",
      level: "warning",
      text: `Gas starters are paused: the executor has ${formatEther(h.gasStarterLowReserve)} ETH, at its reserve. Top it up so new users can get network fee money.`,
    });
  }
  if (h.consecutiveFailures >= FAILURES_BEFORE_ALERT) {
    out.push({
      key: "tick-failing",
      level: "critical",
      text: `Agent has failed ${h.consecutiveFailures} checks in a row. Last error: ${h.lastError ?? "unknown"}`,
    });
  }
  if (isStale(h, nowMs, o.tickSeconds)) {
    out.push({ key: "stale", level: "critical", text: "Agent hasn't completed a check recently. It may be stuck." });
  }
  for (const [job, w] of Object.entries(waiting)) {
    // "Waiting for the market" is normal; only errors that keep retrying need a human.
    if (w.reason.startsWith("Retrying:") && chainNow - w.since > o.stuckSeconds) {
      out.push({ key: `stuck:${job}`, level: "warning", text: `${job} has been failing for over ${Math.round(o.stuckSeconds / 3600)}h: ${w.reason}` });
    }
  }
  return out;
}

/** Sends each alert at most once per `repeatMs` (per key), to the log and an optional webhook. */
export class AlertSender {
  private lastSent = new Map<string, number>();
  private webhook: string | undefined;
  private label: string;
  private repeatMs: number;
  constructor(webhook: string | undefined, label: string, repeatMs = 6 * 3600 * 1000) {
    this.webhook = webhook;
    this.label = label;
    this.repeatMs = repeatMs;
  }

  async send(alerts: Alert[], nowMs: number) {
    for (const a of alerts) {
      const last = this.lastSent.get(a.key);
      if (last !== undefined && nowMs - last < this.repeatMs) continue;
      this.lastSent.set(a.key, nowMs);
      const text = `[${this.label}] ${a.level === "critical" ? "🔴" : "🟠"} ${a.text}`;
      log("alert", text);
      if (!this.webhook) continue;
      try {
        // `text` for Slack-style hooks, `content` for Discord.
        await fetch(this.webhook, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text, content: text }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch (e) {
        log("alert", `webhook failed: ${(e as Error).message}`);
      }
    }
  }
}
