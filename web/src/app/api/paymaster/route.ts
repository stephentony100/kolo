import { NextResponse, type NextRequest } from "next/server";
import type { Hex } from "viem";
import { decodeCalls, rejectReason } from "@/lib/sponsorship";

/**
 * Paymaster proxy (ERC-7677). CDP's endpoint URL carries our client key, so it lives only on the server
 * (CDP_PAYMASTER_URL, never NEXT_PUBLIC_). Every user operation is checked before forwarding so our gas
 * credits only sponsor Kolo actions (see lib/sponsorship.ts). Configure the same allowlist in the CDP portal
 * as a second layer.
 */

const CDP_PAYMASTER_URL = process.env.CDP_PAYMASTER_URL;
// The Base Account popup calls this endpoint from keys.coinbase.com.
const ALLOWED_ORIGINS = new Set(["https://keys.coinbase.com", process.env.NEXT_PUBLIC_APP_ORIGIN ?? ""].filter(Boolean));
const RATE_LIMIT = 30; // requests per IP per minute
const hits = new Map<string, { n: number; reset: number }>();

function cors(origin: string | null) {
  const h: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

function rpcError(id: unknown, message: string, origin: string | null, status = 200) {
  return NextResponse.json({ jsonrpc: "2.0", id, error: { code: -32602, message } }, { status, headers: cors(origin) });
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req.headers.get("origin")) });
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) hits.set(ip, { n: 1, reset: now + 60_000 });
  else if (++h.n > RATE_LIMIT) return rpcError(null, "rate limited", origin, 429);

  let body: { id?: unknown; method?: string; params?: unknown[] };
  try {
    body = await req.json();
  } catch {
    return rpcError(null, "invalid JSON", origin, 400);
  }
  if (!CDP_PAYMASTER_URL) return rpcError(body.id, "gas sponsorship is not configured", origin);
  if (body.method !== "pm_getPaymasterStubData" && body.method !== "pm_getPaymasterData") {
    return rpcError(body.id, "method not allowed", origin);
  }
  const userOp = body.params?.[0] as { callData?: Hex } | undefined;
  const calls = userOp?.callData ? decodeCalls(userOp.callData) : null;
  if (!calls || calls.length === 0) return rpcError(body.id, "unrecognised user operation", origin);
  for (const c of calls) {
    const why = rejectReason(c);
    if (why) return rpcError(body.id, `not sponsored: ${why}`, origin);
  }

  const upstream = await fetch(CDP_PAYMASTER_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await upstream.json();
  // Operator visibility when CDP declines (e.g. a policy or billing limit); logs the reason, never the URL or the op.
  if (!upstream.ok || data?.error)
    console.warn(`[paymaster] ${body.method} declined: HTTP ${upstream.status} ${JSON.stringify(data?.error ?? null).slice(0, 300)}`);
  return NextResponse.json(data, { status: upstream.status, headers: cors(origin) });
}
