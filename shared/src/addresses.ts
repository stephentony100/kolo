import type { Address } from "viem";

// Every address used by Kolo lives here, each with a note on where it was verified.
// Verified 2026-11-25 against Base mainnet (chainId 8453) at block ~62,262,600.

export const BASE_CHAIN_ID = 8453;

export const BASE_MAINNET = {
  // Native USDC on Base. Verified: onchain code + symbol() = "USDC"; token0 of every Aero USDC/stock pool.
  USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  // Canonical WETH predeploy. Verified: Aero SwapRouter constructor arg _WETH9 (Basescan verified source).
  WETH: "0x4200000000000000000000000000000000000006",

  // --- B20 / tokenized-stock protocol ---
  // B20 PolicyRegistry precompile. Verified: docs.base.org/specifications/b20/reference/constants and
  // GET api.coinbase.com/v1/tokenized-stocks/chains (policy_registry_address).
  POLICY_REGISTRY: "0x8453000000000000000000000000000000000002",
  // B20 factory precompile. Verified: docs.base.org/specifications/b20/reference/constants.
  B20_FACTORY: "0xB20f000000000000000000000000000000000000",
  // Coinbase oracle registry: getOracleParams(token) -> (multiplier, paused). Feeds freeze when paused.
  // Verified: docs.base.org/build-on-base/integrate-defi/list-tokenized-stocks + Basescan verified "OracleRegistry";
  // multiplier returned matches token.uiMultiplier() for NVDAc/AAPLc/SNDKc/GOOGLc.
  ORACLE_REGISTRY: "0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD",

  // --- Aero (Dromos Labs; successor of Aerodrome) concentrated-liquidity deployment ---
  // Source: github.com/dromos-labs/metadex-slipstream-public/blob/main/deployment-addresses/cl-base.json
  // Cross-checked: factory() of the busiest USDC/stock pools; Basescan tags "Dromos: CL Factory" / "Dromos: Swap Router".
  AERO_CL_FACTORY: "0x9CB220581b91b0C83223012FE69688b92aD07a76",
  AERO_SWAP_ROUTER: "0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418",
  // quoteExactInputSingleV3(pool, tokenIn, amountIn, sqrtPriceLimitX96) — call via eth_call (non-view).
  AERO_METAQUOTER: "0x1dDfeC5058180C207F55BB77D95AcDd0d8227868",

  // Multicall3 (standard deterministic deployment).
  MULTICALL3: "0xcA11bde05977b3631167028862bE2a173976CA11",
} as const satisfies Record<string, Address>;

// ERC-8021 Builder Code. Issued 2026-11-26 by POST https://api.base.dev/v1/agents/builder-codes for the
// agent executor wallet 0xbebDCeFf3Cf4b2a11CdF68655b612B6df78b293C (same address always returns the same code).
// Attribution doesn't depend on the onchain registry (minting is paused). Link it to a Dashboard project later.
export const BUILDER_CODE = "bc_rr5smzgt";
export const EXECUTOR_ADDRESS: Address = "0xbebDCeFf3Cf4b2a11CdF68655b612B6df78b293C";

// Tokenized Stocks API (public, no key). Note: some local DNS resolvers fail on api.coinbase.com;
// it resolves fine via public DNS (e.g. 1.1.1.1).
export const TOKENIZED_STOCKS_API = "https://api.coinbase.com/v1/tokenized-stocks";
