import http from "node:http";
import { isAddress } from "viem";
import { config } from "./config.ts";
import type { PushSub, State } from "./store.ts";
import { formatEther } from "viem";
import { isStale, type Health } from "./alerts.ts";
import { log } from "./log.ts";
import { RateLimiter, ipKey, sentLast24h } from "./gas.ts";
import type { GasStarter } from "./starter.ts";
import { allowedOrigin } from "./cors.ts";

const MAX_BODY = 8_192;
const MAX_SUBS_PER_ADDRESS = 5;
const MAX_RECENT = 50;

/**
 * Small read API for the web app + push subscription endpoint. No framework, no auth: everything here is
 * either public onchain data or a browser asking to be notified about an address's (public) activity.
 */
export function startServer(getState: () => State, save: () => void, getHealth: () => Health, gasStarter?: GasStarter) {
  const gasLimiter = new RateLimiter(config.gasStarter.perIpPerHour, 3600_000);
  const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin(req.headers.origin, config.webOrigins));
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    if (req.method === "OPTIONS") return end(res, 204);
    const url = new URL(req.url ?? "/", "http://x");
    const state = getState();

    try {
      if (req.method === "GET" && url.pathname === "/health") {
        // 503 when stuck or failing, so the host restarts us and an uptime monitor pages a human.
        const h = getHealth();
        const stale = isStale(h, Date.now(), config.tickSeconds);
        const ok = !stale && h.consecutiveFailures < 3;
        return json(res, ok ? 200 : 503, {
          ok,
          stale,
          lastBlock: state.lastBlock,
          lastTick: state.lastTick ?? null,
          consecutiveFailures: h.consecutiveFailures,
          lastError: h.lastError ?? null,
          executorEth: h.executorWei !== undefined ? formatEther(h.executorWei) : null,
          lowGas: h.executorWei !== undefined && h.executorWei < config.lowGasWei,
        });
      }
      if (req.method === "GET" && url.pathname === "/circles") {
        const member = (url.searchParams.get("member") ?? "").toLowerCase();
        if (!isAddress(member)) return json(res, 400, { error: "member must be an address" });
        const ids = Object.values(state.circles)
          .filter((c) => c.members.includes(member) || c.organizer === member)
          .map((c) => c.id)
          .sort((a, b) => Number(b) - Number(a));
        return json(res, 200, { ids });
      }
      if (req.method === "GET" && url.pathname === "/goals") {
        const owner = (url.searchParams.get("owner") ?? "").toLowerCase();
        if (!isAddress(owner)) return json(res, 400, { error: "owner must be an address" });
        const ids = Object.values(state.goals)
          .filter((g) => g.owner === owner)
          .map((g) => g.id)
          .sort((a, b) => Number(b) - Number(a));
        return json(res, 200, { ids });
      }
      if (req.method === "GET" && url.pathname === "/payouts") {
        const id = url.searchParams.get("circle") ?? "";
        if (!/^\d+$/.test(id)) return json(res, 400, { error: "circle must be a circle id" });
        const payouts = state.payouts
          .filter((p) => p.circle === id)
          .sort((a, b) => a.round - b.round) // stable: payouts of the same round keep chain order
          .map(({ circle: _, ...p }) => p);
        return json(res, 200, { payouts });
      }
      if (req.method === "GET" && url.pathname === "/payouts/recent") {
        // Newest first across every circle, for the public stats page.
        const limit = Math.min(Math.max(Math.floor(Number(url.searchParams.get("limit") ?? 8)) || 8, 1), MAX_RECENT);
        const payouts = state.payouts
          .slice(-limit)
          .reverse()
          .map(({ circle, ...p }) => ({ id: circle, ...p }));
        return json(res, 200, { payouts });
      }
      if (req.method === "GET" && url.pathname === "/missed") {
        const id = url.searchParams.get("circle") ?? "";
        if (!/^\d+$/.test(id)) return json(res, 400, { error: "circle must be a circle id" });
        const missed = state.missed.filter((m) => m.circle === id).map(({ circle: _, ...m }) => m);
        return json(res, 200, { missed });
      }
      if (req.method === "GET" && url.pathname === "/recap") {
        const id = url.searchParams.get("circle") ?? "";
        return json(res, 200, { recap: state.recaps?.[id] ?? null });
      }
      if (req.method === "GET" && url.pathname === "/status") {
        // Why is something waiting? e.g. /status?key=circle:3:round:1
        const key = url.searchParams.get("key") ?? "";
        return json(res, 200, { waiting: state.waiting[key] ?? null });
      }
      if (req.method === "GET" && url.pathname === "/stats") {
        const s = state.stats;
        return json(res, 200, {
          wallets: s.wallets.length,
          circlesCreated: s.circlesCreated,
          membersJoined: s.membersJoined,
          contributions: s.contributions,
          usdcContributed: s.usdcContributed,
          roundsPaidOut: s.roundsPaidOut,
          usdcSwapped: s.usdcSwapped,
          goalsCreated: s.goalsCreated,
          autosavesSet: s.autosavesSet,
          vaultDeposits: s.vaultDeposits,
          usdcSaved: s.usdcSaved,
          activeCircles: Object.values(state.circles).filter((c) => c.status === "active").length,
          updatedAt: state.lastTick ?? null,
          // Operator transparency, not a user metric: ETH the executor sent new users for network fees.
          gasStarters: {
            sent: state.gas.total,
            eth: formatEther(BigInt(state.gas.totalWei)),
            last24h: sentLast24h(state.gas, Math.floor(Date.now() / 1000)),
          },
        });
      }
      if (req.method === "GET" && url.pathname === "/push/key") {
        return json(res, 200, { publicKey: config.vapid?.publicKey ?? null });
      }
      if (req.method === "POST" && url.pathname === "/push/subscribe") {
        const body = await readJson(req);
        const address = String(body?.address ?? "").toLowerCase();
        const sub = body?.subscription as PushSub | undefined;
        if (!isAddress(address) || !sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) {
          return json(res, 400, { error: "address and a valid push subscription are required" });
        }
        const list = (state.subscriptions[address] ?? []).filter((s) => s.endpoint !== sub.endpoint);
        list.push({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
        state.subscriptions[address] = list.slice(-MAX_SUBS_PER_ADDRESS);
        save();
        log("api", `push subscription for ${address}`);
        return json(res, 200, { ok: true });
      }
      if (req.method === "POST" && url.pathname === "/gas/request") {
        // A few cents of ETH so a new user's smart wallet can pay network fees while the paymaster is off.
        if (!gasStarter) return json(res, 404, { error: "not found" });
        if (!gasLimiter.hit(ipKey(clientIp(req)), Date.now())) return json(res, 429, { status: "rate_limited" });
        let body: Record<string, unknown> | null;
        try {
          body = await readJson(req);
        } catch {
          return json(res, 400, { status: "bad_request", error: "body must be JSON" });
        }
        const address = (typeof body?.address === "string" ? body.address : "").toLowerCase();
        if (!isAddress(address)) return json(res, 400, { status: "bad_request", error: "address must be an address" });
        const result = await gasStarter(address);
        return json(res, 200, result);
      }
      if (req.method === "POST" && url.pathname === "/push/unsubscribe") {
        const body = await readJson(req);
        const endpoint = String(body?.endpoint ?? "");
        for (const a of Object.keys(state.subscriptions)) {
          state.subscriptions[a] = state.subscriptions[a].filter((s) => s.endpoint !== endpoint);
        }
        save();
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: "not found" });
    } catch (e) {
      return json(res, 400, { error: (e as Error).message });
    }
  });
  server.listen(config.port, () => log("api", `listening on :${config.port}`));
  return server;
}

/**
 * The caller's IP for rate limiting. Behind the host's proxy (Railway), the last X-Forwarded-For entry is the one
 * the proxy itself saw; earlier entries are whatever the client sent, so they are not trusted.
 */
function clientIp(req: http.IncomingMessage): string {
  const xff = req.headers["x-forwarded-for"];
  const list = (Array.isArray(xff) ? xff.join(",") : (xff ?? "")).split(",").map((s) => s.trim()).filter(Boolean);
  return list.at(-1) ?? req.socket.remoteAddress ?? "unknown";
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function end(res: http.ServerResponse, status: number) {
  res.writeHead(status);
  res.end();
}

function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("body too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        reject(new Error("invalid JSON"));
      }
    });
  });
}
