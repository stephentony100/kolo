import { Attribution } from "ox/erc8021";
import type { Hex } from "viem";

// ERC-8021 Builder Code attribution (docs.base.org/specifications/builder-codes/for-app-developers).
// Get the code from dashboard.base.org > Settings > Project Settings > Builder Code.
const BUILDER_CODE = process.env.NEXT_PUBLIC_BUILDER_CODE;

export const DATA_SUFFIX: Hex | undefined = BUILDER_CODE
  ? Attribution.toDataSuffix({ codes: [BUILDER_CODE] })
  : undefined;

/**
 * Every write must carry the suffix — traction is attributed through it. In production a missing
 * builder code is a hard error (no transaction goes out unattributed); in development it only warns.
 */
export function requireDataSuffix(): Hex | undefined {
  if (DATA_SUFFIX) return DATA_SUFFIX;
  if (process.env.NODE_ENV === "production") {
    throw new Error("NEXT_PUBLIC_BUILDER_CODE is not set: refusing to send an unattributed transaction");
  }
  console.warn("[kolo] NEXT_PUBLIC_BUILDER_CODE not set: dev transaction sent without builder-code attribution");
  return undefined;
}
