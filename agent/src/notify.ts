import { sendNotification, setVapidDetails } from "web-push";
import { config } from "./config.ts";
import type { State } from "./store.ts";
import { log } from "./log.ts";

export type Message = { title: string; body: string; url: string };

/** Notifications queued during a tick; each (address, key) is sent at most once, ever. */
export class Outbox {
  items: { to: string; key: string; msg: Message }[] = [];
  push(to: string, key: string, msg: Message) {
    this.items.push({ to: to.toLowerCase(), key: `${key}:${to.toLowerCase()}`, msg });
  }
}

if (config.vapid) setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);

export async function flush(state: State, outbox: Outbox, now: number) {
  for (const { to, key, msg } of outbox.items) {
    if (state.sent[key]) continue;
    state.sent[key] = now;
    const subs = state.subscriptions[to] ?? [];
    if (!config.vapid || subs.length === 0) {
      log("notify", `(no push) ${to}: ${msg.title}`);
      continue;
    }
    for (const sub of [...subs]) {
      try {
        await sendNotification(sub, JSON.stringify({ title: msg.title, body: msg.body, url: msg.url }), { TTL: 86400 });
        log("notify", `sent to ${to}: ${msg.title}`);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          // Subscription expired or revoked: forget it.
          state.subscriptions[to] = (state.subscriptions[to] ?? []).filter((s) => s.endpoint !== sub.endpoint);
        } else log("notify", `push failed for ${to}: ${(e as Error).message}`);
      }
    }
  }
  outbox.items = [];
}
