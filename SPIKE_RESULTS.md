# Day-1 Spike Results — 2026-11-25

**Verdict: GO.** Contracts can receive, hold, swap into and transfer out B20 tokenized stocks. There's no need to fall back to a direct-to-wallet design.

All checks ran against **live Base mainnet** (block ~62.26M). Foundry isn't installed on this machine yet, so the "fork" checks used `eth_simulateV1` (multi-call simulation on mainnet state) instead of `forge --fork-url`. They'll be re-run as real Foundry fork tests once Foundry v1.9.0+ is installed (see "Blocked on you").

Scripts live in `agent/scripts/` and run with `node agent/scripts/<name>.ts` (Node 24 strips the types natively).

## 1. Can a contract receive, hold and transfer B20 stocks? — YES

- **Transfer policy:** every tradable stock uses **policy ID 5** for `TRANSFER_SENDER`, `TRANSFER_RECEIVER` and `TRANSFER_EXECUTOR`. `policyExists(5) = true`, and `isAuthorized(5, freshAddress) = true` for a never-used address. It behaves like a sanctions-style blocklist, not an allowlist. _(explore.ts)_
- **Real contracts already do it:** Aero pools, which are 45-byte clone contracts, send and receive NVDAc thousands of times a day. _(find-pools.ts)_
- **Full Kolo flow, simulated** _(simulate-flow.ts)_:
  1. USDC goes to the contract address, which has bytecode set via a state override.
  2. The contract calls `approve(router)`.
  3. The contract calls `exactInputSingle`: 100 USDC → 0.66877509 NVDAc (371k gas).
  4. The contract transfers the NVDAc to the recipient.
  5. The recipient transfers it onward.

  Every step returned status 1, and the balances reconcile.

- **Multiplier:** `balanceOfUI` applies it. NVDAc: raw 0.33438754 → 0.33456742 shares (multiplier 1.000538).
- **Precompile tooling:** the docs say Foundry **v1.8.4+** runs B20 precompiles locally, and **v1.9.0+ with `hardfork = "base:Denim"`** is needed for mainnet forks. Older Foundry versions revert on every B20 call. `contracts/foundry.toml` is already set up this way.

## 2. Where do we swap? — Aero (Dromos Labs, formerly Aerodrome) CL pools

- **Factory** `0x9CB2…7a76`. **SwapRouter** `0x9Ee3…D418`: Uniswap-v3 style, and `ExactInputSingleParams` takes `tickSpacing` instead of `fee`. **Metaquoter** `0x1dDf…7868`. Source: `dromos-labs/metadex-slipstream-public/deployment-addresses/cl-base.json`, cross-checked onchain and against Basescan tags.
- There's a USDC pool at **tickSpacing 10** for 13 of the 14 stocks that have NAV feeds. Pool fees are dynamic (1.6–5.25 bps). Pool TVL ranges from about $0.22M to $1.9M.
- Price check at 21:35 UTC (Wednesday, after the US close). Spread is what we pay relative to NAV; a negative number means we buy below NAV:

| Stock | NAV     | $1000 buy vs NAV | Pool TVL |
| ----- | ------- | ---------------- | -------- |
| NVDA  | $149.87 | −19 bps          | $1.92M   |
| AMZN  | $244.57 | +1 bp            | $1.46M   |
| GOOGL | $272.98 | +21 bps          | $1.40M   |
| SNDK  | $591.36 | +9 bps           | $1.25M   |
| ANT   | $83.05  | −29 bps          | $1.20M   |
| SPCX  | $127.78 | +9 bps           | $1.05M   |
| META  | $608.48 | −5 bps           | $0.73M   |
| AAPL  | $355.08 | +4 bps           | $0.43M   |
| TSLA  | $379.90 | −8 bps           | $0.44M   |
| MSTR  | $80.70  | +5 bps           | $0.40M   |
| MSFT  | $490.83 | −24 bps          | $0.37M   |
| CRCL  | $48.51  | +37 bps          | $0.23M   |
| INTC  | $54.44  | +15 bps          | $0.22M   |

→ A NAV floor at 1% max slippage leaves plenty of headroom. Even $1000 rounds barely move these pools.

- **COIN** has a NAV feed but no Aero USDC pool, so it's excluded. A second, older CL factory (`0xf8f2…61Ef`) holds smaller pools. Uniswap v4 also carries some stock flow. We ignore both for now.

## 3. NAV feeds — fresh, 24/5

- The API lists 14 feeds; there are 425 tokens in total and 138 with nonzero supply. Every feed is 8 decimals with the description "Coinbase XXX". Feed values are **per token** and already multiplier-adjusted, so `tokens = usdc / navPrice`. The swap result above confirms this.
- **Staleness at 21:35 UTC (after the close):** 2–175 minutes. The feeds kept updating after 21:00 UTC, so they run **24/5**, not only during regular hours. Quiet names (MSFT, GOOGL) can go about 3 hours without an update because there was no 0.5% move. Real staleness will be weekends, holidays and corporate-action pauses.
- **Oracle registry** `0x3f3E…5CaD`: `getOracleParams(token) → (multiplier, paused)`. Its multiplier equals `token.uiMultiplier()` for every token sampled. `paused` was false for all of them. We'll use `paused` as a hard "wait" signal.

## Things that differ from the brief (live docs win)

1. **The venue is Aero, not "Aerodrome router".** Aerodrome merged into Aero (Dromos Labs). The stock liquidity sits on Aero's new CL factory, and the classic Aerodrome v2 router isn't the right integration.
2. **The Base Account SDK docs moved to CDP** (the package is still `@base-org/account`), and **Base App is renamed Coinbase Wallet**. OnchainKit and MiniKit are retired, which matches the brief.
3. **Builder Codes:** register on dashboard.base.org to get a code. Build the suffix with `ox/erc8021 Attribution.toDataSuffix` (needs viem ≥ 2.45). Wagmi **doesn't** apply a `dataSuffix` set in `createConfig` to connected-wallet transactions, so it has to be passed on **every** write, or as the `dataSuffix` capability on `sendCalls`.
4. **Base now has 200 ms blocks** (Denim). Size `getLogs` ranges accordingly. `mainnet.base.org` rate-limits `getLogs`, so the agent will need a real RPC (publicnode works for now).
5. **This machine's DNS can't resolve `api.coinbase.com`.** It's fine through public DNS. This is a local-environment issue only.
6. Feeds are 24/5, so the "waiting for market open" state mostly matters on weekends.

## Proposed decisions for the contracts milestone (please confirm)

- **Circles: one `KoloCircles` registry contract, not a factory.** It's simpler. There's one address to index for `/stats` and notifications, and a user approves USDC once for every circle. There's no per-circle deployment gas and no clone or init code. The trade-off is that all circle funds sit in one contract. That's acceptable with tiny mainnet limits, no admin fund access, and no upgradeability.
- **Swap path:** USDC → stock single-hop on Aero through the SwapRouter. The `(token, feed, tickSpacing)` stock list is fixed in the constructor, with no admin add, so nobody can swap in a fake feed to weaken the floor.
- **Floor:** `minOut ≥ usdcIn × 10^8 / navPrice × (1 − maxSlippageBps)`, default 100 bps. Revert if `block.timestamp − updatedAt > maxStaleness` **or** the oracle registry reports `paused`. `staleMode` is a constructor flag, default **WAIT**.
- **Missed payments:** a member who is behind can't receive a payout. Their slot's pot is bought into stock and held, then released once they catch up. Anything still held when the circle ends is redistributed pro-rata to compliant members. This is the brief's MVP rule as written.
- **Autosave v1:** a USDC allowance to the vault, plus an **onchain per-period cap** the user sets. The executor can only pull up to that cap, and only into the user's own goal. Spend Permissions still exist on Base Account; I'd add them as v2 once the core works, since fork tests can't easily exercise them.
- **Dependencies to add:** `forge-std`, OpenZeppelin (SafeERC20, ReentrancyGuard), and `base-std` (the canonical B20 interfaces).

## Blocked on you

- **Install Foundry ≥ v1.9.0.** My attempt to pipe the installer into bash was blocked by the permission system. In Git Bash, run:
  `curl -L https://foundry.paradigm.xyz | bash` then `foundryup`. Check it with `forge --version`.
- Confirm the decisions above, or change them.
- Register the app on **dashboard.base.org** to get the Builder Code.
