// Gas starter, web side (pure parts; the hook is hooks/useGasStarter.ts). While the paymaster is off, the agent
// sends a signed-in user who holds USDC but no ETH a few cents of ETH, so their wallet can pay network fees.
// The web never sends this ETH: it only asks the agent (POST /gas/request).

/** Mirrors the agent's defaults (GAS_STARTER_MIN_USDC, GAS_STARTER_THRESHOLD_WEI). The agent decides; these only gate asking. */
export const GAS_STARTER_MIN_USDC = 1_000_000n; // $1
export const GAS_STARTER_THRESHOLD_WEI = 10_000_000_000_000n; // 0.00001 ETH

/** How long to watch the balance for the ETH to arrive before saying it didn't work. */
export const GAS_STARTER_WAIT_MS = 60_000;
/** "busy" from the agent: try again after this, a few times. */
export const GAS_STARTER_BUSY_RETRY_MS = 5_000;
export const GAS_STARTER_BUSY_TRIES = 3;

export type GasStarterStatus = "idle" | "requesting" | "ready" | "not_eligible" | "error";

/** Internal phase per address. "waiting" = the agent sent (or may have sent) the ETH; watching the balance. */
export type GasPhase = "requesting" | "waiting" | "ready" | "not_eligible" | "error";

export function needsGasStarter(usdc: bigint, eth: bigint): boolean {
  return usdc >= GAS_STARTER_MIN_USDC && eth < GAS_STARTER_THRESHOLD_WEI;
}

/** What the agent's answer means for the UI. "retry" = the agent was busy; ask again shortly. */
export function phaseFromResponse(httpStatus: number, body: unknown): GasPhase | "retry" {
  const status = body && typeof body === "object" ? (body as { status?: unknown }).status : undefined;
  if (httpStatus !== 200) return "error";
  switch (status) {
    case "sent":
    case "pending":
      return "waiting";
    case "not_needed":
      return "ready";
    case "not_eligible": // low USDC, already sent recently, or a wallet that can't take a plain transfer
    case "unavailable": // daily cap reached or switched off: nothing the user can do, so stay quiet
      return "not_eligible";
    case "busy":
      return "retry";
    default:
      return "error"; // failed, or anything unexpected
  }
}

/** The status screens see. Before any request, it follows the balances. */
export function gasStarterStatus(
  enabled: boolean,
  phase: GasPhase | undefined,
  usdc: bigint | undefined,
  eth: bigint | undefined,
): GasStarterStatus {
  if (!enabled) return "idle";
  if (phase === "requesting" || phase === "waiting") return "requesting";
  if (phase) return phase;
  if (usdc === undefined || eth === undefined) return "idle";
  if (eth >= GAS_STARTER_THRESHOLD_WEI) return "ready";
  if (usdc < GAS_STARTER_MIN_USDC) return "not_eligible";
  return "idle";
}

// ---- Per-address phase, shared across pages (AppShell remounts on every navigation) ----

type Entry = { phase: GasPhase; since: number };
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

export function subscribeGasStarter(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function gasStarterEntry(address: string): Entry | undefined {
  return entries.get(address.toLowerCase());
}

export function setGasStarterPhase(address: string, phase: GasPhase, now = Date.now()) {
  entries.set(address.toLowerCase(), { phase, since: now });
  for (const fn of listeners) fn();
}

// ---- Once per session per address ----

const asked = new Set<string>();
const askedKey = (address: string) => `kolo.gasStarter.${address.toLowerCase()}`;

export function wasAsked(address: string): boolean {
  if (asked.has(address.toLowerCase())) return true;
  try {
    return sessionStorage.getItem(askedKey(address)) === "1";
  } catch {
    return false;
  }
}

export function markAsked(address: string) {
  asked.add(address.toLowerCase());
  try {
    sessionStorage.setItem(askedKey(address), "1");
  } catch {}
}
