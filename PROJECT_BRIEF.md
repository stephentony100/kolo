# Project Brief — Kolo (working name)

> Read this whole file before writing code. It explains what we are building, why, the hard constraints, and the order of work. When something here conflicts with live docs, **the live docs win** — tell me what changed.

## 1. One-line summary

**Kolo is a PiggyVest-style savings app on Base where people save into US stocks instead of cash — alone (Autosave, Targets, Locks) or together in rotating savings circles (ajo/esusu) whose payouts are tokenized stocks.**

"Kolo" is the Nigerian word for a clay money box. It is a working name — keep it in one config constant so it can be renamed. Never use the PiggyVest name or branding anywhere.

## 2. Context: the hackathon

- **Event:** Base "Stocks Maxxing Season" — https://www.base.org/stocksmaxxing (rules: /stocksmaxxing/rules)
- **Deadline:** Dec 12, 2026 (some press said Dec 5 — treat **Dec 5 as our internal code-freeze**).
- **Track we enter:** Meme & Community Economies ($61K pool) — "new ways to organize communities around tokenized equities." Circles are our lead feature. Agentic Stock Finance is a secondary angle (the execution agent).
- **Judging (reported):** onchain traction 50%, product quality 25%, build-in-public 25%.
  → **Real users on mainnet beat polish.** Ship a working core early, then iterate.
- **Submission needs:** public X post with video demo tagging @buildonbase + submission form. Must be built on Base and stock-linked.
- **Rule constraints:** no claims of rights the token doesn't give (e.g. voting rights), no misrepresented endorsements, no metric manipulation.

## 3. Users and the core loop

Primary users: young Nigerians / Africans who already use ajo and PiggyVest but can't easily buy US stocks. They arrive from a **WhatsApp/Telegram invite link** on a phone.

Core loop (Circle):
1. Organizer creates a circle: name, weekly/monthly contribution (USDC), member cap, stock basket (e.g. 50% AAPL / 50% NVDA), payout order.
2. Organizer shares invite link → member opens it → passkey smart wallet → joins in ≤2 taps.
3. Each round, every member contributes USDC.
4. When the round closes, the pot is swapped into the basket and **sent to that round's recipient**.
5. Repeat until everyone has received a payout.

Single-player features (retention layer):
- **Targets:** "Save toward 1 share of NVDA" with a progress bar.
- **Autosave:** recurring USDC amount auto-buys a stock/basket.
- **Lock:** stock tokens held in the vault until a user-chosen date.

## 4. Hard technical facts about tokenized stocks on Base (READ CAREFULLY)

Source: https://docs.base.org/specifications/b20/tokenized-stocks-on-base (also fetch `.md` version). Re-verify everything here.

- Coinbase tokenized stocks are **B20** tokens (ERC-20 extension), deployed as **native precompiles** — no bytecode on Basescan. Identify tokens by **contract address, not symbol**.
- **Token list API (no key):** `GET https://api.coinbase.com/v1/tokenized-stocks`
- **NAV feeds API:** `GET https://api.coinbase.com/v1/tokenized-stocks/nav-feeds` (Chainlink V3 aggregator addresses, 8 decimals).
- **Oracle registry:** `0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD` (multiplier + pause flag) — verify.
- **1 token ≠ 1 share.** Always apply the multiplier (WAD, 1e18). Use `uiMultiplier()`, `balanceOfUI()`, `toUIAmount()`, `fromUIAmount()`. Do NOT use deprecated `toScaledBalance`/`toRawBalance`.
- **Dividends** are reinvested via a multiplier increase (no cash, no transfer). Splits also via multiplier. UI must show "shares" = UI amount, and can show "dividends reinvested" by tracking multiplier changes.
- **Transfers are policy-gated** (allowlist/blocklist). Blocked transfers revert. `approve()` is NOT gated, so an allowance ≠ funds can move. Use `policyExists(policyId)` before `isAuthorized(policyId, account)` (the latter never reverts).
- **Pauses are per-function.** Monitor them.
- **Price feeds:** Token price = equity price × multiplier (total-return values). Update on 0.5% deviation or 24h heartbeat. **Verified 2026-11-25: feeds run 24/5** (they kept updating after the US close); quiet names can go ~3h without an update. Weekends/holidays/corporate-action pauses: feed freezes, `updatedAt` stops advancing. **Never settle against a stale feed without explicit handling.** Feed values are **per token** and already multiplier-adjusted (`tokens = usdc / navPrice`).
- DEX trading continues 24/7, so DEX price can diverge from NAV off-hours. **Aerodrome is now Aero (Dromos Labs).** Stock liquidity sits on Aero's CL factory `0x9CB2…7a76`; swap through its SwapRouter `0x9Ee3…D418` (Uniswap-v3 style, keyed by `tickSpacing`, USDC pools at tickSpacing 10) and quote with the Metaquoter `0x1dDf…7868`. 13 stocks have both a NAV feed and an Aero USDC pool (COIN has a feed but no pool). See `shared/src/addresses.ts`, `shared/src/stocks.ts`.
- Oracle registry `getOracleParams(token) → (multiplier, paused)`; `paused = true` is a hard wait.

> **Spike result (2026-11-25): GO.** Contracts can receive, hold, swap into and transfer out B20 stocks (every stock uses one shared blocklist-style policy that fresh addresses pass). Full report: `SPIKE_RESULTS.md`. Fork tests in `contracts/test/fork/` re-verify all 13 stocks.
- Availability: only for persons in **eligible jurisdictions outside the US**. Show an eligibility notice in onboarding.

### Day-1 spike (blocking — do this before building contracts)
1. On a Base mainnet fork (Foundry `--fork-url`), confirm **a contract can receive, hold and transfer B20 stock tokens** (check `isAuthorized` for a fresh contract address; do a real transfer on the fork).
2. Find the **Aerodrome router + USDC/stock pool addresses** for the supported stocks (base.org/stocks lists venues). Do a forked swap USDC → stock.
3. Read NAV feed `latestRoundData()` for each stock; log `updatedAt` staleness.
4. Report results to me before continuing. If contracts cannot hold B20 tokens, we redesign (direct-to-wallet only).

## 5. Architecture

Monorepo:

```
/contracts   Foundry (Solidity ^0.8.24), tests on Base mainnet fork
/web         Next.js (App Router) + TypeScript + Tailwind, wagmi + viem
/agent       Node + TypeScript worker (executor/keeper + notifications)
/shared      ABIs, addresses, token config, types
```

- **Chain:** Base mainnet for real usage. Tokenized stocks likely don't exist on Base Sepolia — for testnet use **mock B20-like tokens** (ERC-20 + multiplier interface) and a mock oracle. Everything should be switchable by config.
- **Wallets/auth:** Base Account (`@base-org/account`; its docs moved to Coinbase Developer Platform as the "Coinbase Wallet SDK", package name unchanged) — passkey smart wallets, **sponsored gas via paymaster**, batched calls (approve + deposit in one tap). Autosave v1 uses an ERC-20 allowance + onchain per-period cap; **Spend Permissions are v2**.
- **Do NOT use** MiniKit, OnchainKit (retired), Farcaster manifests or FID auth. **Base App has been renamed Coinbase Wallet**; it runs standard web apps in its in-app browser. Register the app on the Base Dashboard (dashboard.base.org).
- **Builder Codes (ERC-8021):** attach our builder code to **every** transaction. Suffix = `ox/erc8021` `Attribution.toDataSuffix` (viem ≥ 2.45). Wagmi does **not** apply a `dataSuffix` set in `createConfig` to wallet transactions, and viem's EIP-5792 → `eth_sendTransaction` fallback **drops capabilities**, so it must be attached per write. All writes go through `web/src/hooks/useKoloWrite.ts` (wallet capability when supported, per-call calldata suffix otherwise); `pnpm --filter @kolo/web check:writes` fails the build if anything else sends a transaction.
- **Chain/RPC:** Base has **200 ms blocks** (Denim upgrade; Flashblocks retired). `mainnet.base.org` rate-limits `eth_getLogs`; use a real RPC for the agent/indexer (publicnode works for scripts). Foundry ≥ 1.9 with `hardfork = "base:Denim"` is required for B20 precompiles in tests.
- **Network risk (found 2026-11-26):** some ISP DNS resolvers block `*.coinbase.com` (incl. `keys.coinbase.com`, the Base Account passkey popup). Test sign-up on real Nigerian networks in week 1; fallbacks are secure DNS / the email-OTP wallet path in §9.
- **PWA:** installable (manifest, icons, service worker), web push notifications.

## 6. Smart contracts (MVP spec)

Keep contracts small, audited-by-tests, no upgradeability, no admin ability to move user funds.

### `KoloVault` (personal goals)
- `createGoal(basket, targetShares?, unlockTime?)` → goalId. Basket = list of (stockToken, weightBps), sums to 10_000.
- `deposit(goalId, usdcAmount, minOuts[])` → swaps USDC into basket via Aerodrome router, credits goal balances.
- `autosaveDeposit(goalId, user, ...)` callable by **executor** only, pulling USDC via spend permission/allowance, under user-set limits (amount per period).
- `withdraw(goalId)` → sends stock tokens to owner; reverts before `unlockTime` if locked.
- View helpers: shares per stock (UI units), value in USDC via NAV feed.

### `KoloCircle` (one contract per circle via `KoloCircleFactory`, or a single registry — choose the simpler, justify it)
- Params: token USDC, contribution amount, period length, max members, basket, payout order (join order by default; organizer can shuffle before start).
- `join()` before start; `start()` by organizer (locks membership + order).
- `contribute(round)` — USDC transferFrom; one contribution per member per round.
- `executeRound(round, minOuts[])` — after round deadline; callable by **anyone** (executor normally); swaps pot → basket → transfers to recipient.
- **Missed payments (MVP rule):** a member who is behind on contributions cannot receive their payout until caught up; their slot's pot is held in stock and released when they catch up (or at circle end, redistributed pro-rata to compliant members — document the choice). Keep it simple and visible in UI.
- Events for everything (indexing + notifications).

### Decisions locked on 2026-11-26 (implemented in `contracts/src`)
- **KoloCircles is a single registry** with strict per-circle accounting (per-circle USDC + per-stock held balances; payouts never use `balanceOf(this)`; invariant-tested). Caps: per circle `maxMembers × contribution × (1 + depositRounds) ≤ $50`, global committed ≤ $2,000; caps can only be lowered (raise = redeploy). Owner pause blocks **new circles, joins and vault deposits/autosave only** — contributions to running circles, payouts, finalize/settle, refunds, withdrawals and claims always work.
- Fixed stock list in the constructor; each circle/goal snapshots its basket at creation.
- NAV floor with explicit decimal normalization (USDC 6, feed and token decimals read onchain); `maxStaleness = 25h`, `staleMode = WAIT`, oracle-registry pause = hard wait. Periods are whole weeks (7–35 days) and the first deadline must fall **Mon–Thu UTC**, so every deadline does. `executeRound`/`finalizeRound`/`settleRound` are executor-only for 6h, then permissionless.
- Missed payments: 48h grace after each deadline; then unpaid members get `missed++` and their optional security deposit (`depositRounds × contribution`, pulled at join) covers the round, else `owed++`. A recipient with `owed > 0` has their payout bought and **held**, released automatically on catch-up. Catch-up USDC for an old round is settled to that round's recipient. At close (deadline + 48h + 7d), stock still held for defaulters is split equally among compliant members; unused deposits are refunded. Payouts to a blocked address are credited and claimable, so one member can't freeze a circle.
- Frontend: exact-amount approvals batched with the action; Autosave approval bounded to cap × N periods.

### Swap safety (both contracts)
- Executor supplies `minOuts`, but the contract also enforces a floor: `minOut >= navValue * (1 - maxSlippageBps)` where navValue comes from the Chainlink feed.
- If feed is **stale** (`block.timestamp - updatedAt > staleness`) or the token/feed is paused → `executeRound` must revert (round waits) OR use a stricter tolerance — make this a config flag, default = **wait**.
- Executor can never redirect funds: outputs always go to the goal owner / round recipient.
- ReentrancyGuard, SafeERC20, checks-effects-interactions. Fuzz tests for rounds and rotation.

## 7. The agent (`/agent`)

A deterministic keeper with an optional LLM for human-readable messages. It is the "agentic" part of the pitch: **NAV-aware execution of savings for groups**.

Jobs (cron, e.g. every 5–15 min):
1. Find due Autosaves and closed Circle rounds (from events / an indexer table).
2. For each: get Aerodrome quote, compare to NAV (feed price × amount). If spread ≤ threshold and feed fresh → execute with `minOuts`. Otherwise wait and log reason ("US market closed — waiting for fresh price").
3. Send notifications: contribution due (24h before), round paid out, autosave executed, "waiting for market open."
4. Optional: LLM writes a short weekly circle recap ("Your circle bought 0.12 NVDA this week…"). No investment advice, no return predictions.

Executor key: dedicated hot wallet with only gas/permissioned roles; store secrets in env, never commit.

## 8. Frontend (`/web`) — screens

Mobile-first (design at 390px wide first). Clean, warm, trustworthy — savings app, not a trading terminal.

1. **Landing / invite page** — `/c/[circleId]` shows circle name, organizer, contribution, basket, members joined, "Join circle" → wallet → join (≤2 taps).
2. **Onboarding** — passkey account creation (see Section 9), eligibility notice, short "what is a tokenized stock" explainer.
2b. **Deposit** — address + QR, "USDC on Base" guide, live balance (see Section 9).
3. **Home** — total saved (USDC value), shares owned per stock, active circles, goals.
4. **Create circle** — amount, frequency, members, basket picker (from token list API), review.
5. **Circle detail** — rounds timeline, who's paid, whose turn, next deadline, contribute button, payout history with Basescan links.
6. **Create goal** — Target / Autosave / Lock; basket; lock date with **volatility warning**.
7. **Goal detail** — progress toward target shares, autosave schedule, withdraw.
8. **Stock info** — price (NAV), market open/closed indicator, multiplier note.

Copy rules: never promise returns or "interest"; say "stocks can go down as well as up"; never imply voting rights; label everything as tokenized stocks issued by Coinbase.

## 9. Onboarding, wallets & funding

**Principle: users must never feel like they are "connecting a wallet."** It should feel like signing up for an app. Funds stay onchain and user-controlled — we never hold user money.

### Sign-up flow (default: Base Account passkeys)
1. User taps "Join circle" (or "Get started").
2. "Create account" → Face ID / fingerprint (passkey). A smart wallet is created behind the scenes — no seed phrase, no extension, no MetaMask, no "Connect Wallet" button as the primary CTA.
3. Done. Every later action (contribute, deposit, withdraw) = one tap + biometric confirm.
4. **All gas is sponsored** via paymaster — users never need ETH. Batch approve + action into one call.
5. Users who already have Base App / Coinbase Wallet approve inside that app (secondary "I already have a wallet" link).

### Funding (getting USDC in) — the real friction point
Build a **Deposit screen** with:
- The user's address as text + **QR code**, with a copy button.
- A short guide: "Send **USDC on the Base network** from Binance, Bybit, or a P2P seller." Warn clearly: wrong network = lost funds.
- Live balance that updates when USDC arrives, then a prompt to make the first contribution.
- **Coinbase Onramp:** integrate only if it works for Nigerian users — verify availability first; hide it behind a feature flag otherwise.
- **Organizer-assisted funding:** circle organizers can send USDC to a new member's address from inside the app ("Fund a member") to help first-timers make their first contribution.

### Fallback: email / phone OTP embedded wallets
Some users won't have passkeys set up. Keep the auth layer behind an interface so we can add **email/phone OTP embedded wallets** (Coinbase Developer Platform embedded wallets or Privy) without rewriting the app. Don't build this first. Trade-off to note: weaker integration with Base Account features such as Spend Permissions for Autosave.

### Validate early
In week 1, test sign-up + deposit with 3–4 real target users. Record where they get stuck. If passkeys are the blocker, add email OTP.

### Never
- No custodial accounts / pooled user funds held by us to "skip wallets" — that makes us a custodian of people's money and stocks.

## 10. Analytics (traction is 50% of the score)

- Builder code on every tx.
- Track: wallets created, circles created, members joined, contributions, rounds executed, USDC saved, goals/autosaves created.
- A simple public `/stats` page reading onchain events — useful for judges and daily build-in-public posts.

## 11. Milestones

| Dates | Deliverable |
|---|---|
| Nov 26 | Day-1 spike results (Section 4) |
| Nov 27–30 | Contracts + fork tests: Vault, Circle, swap safety |
| Dec 1–3 | Web app: passkey onboarding, deposit screen, create/join circle, contribute, home; deploy to mainnet with tiny limits; sign-up test with 3–4 real users |
| Dec 3–4 | Agent: round execution + notifications; goals/autosave UI |
| Dec 5 | **Code freeze**: real circles running, `/stats` page live |
| Dec 6–11 | Bug fixes from real users, polish, demo video |
| Dec 12 | Submit |

## 12. Non-goals (do not build)

- Native mobile app (PWA only for now).
- Naira on-ramp / fiat integrations (accept USDC on Base).
- Yield/interest products, leverage, lending, trading terminal, our own token.
- Our own AMM or price oracle.
- Admin withdrawal or upgradeable proxies.
- Custodial accounts (us holding user funds).
- Email/OTP embedded wallets — only if the week-1 user test shows passkeys are a blocker.

## 13. How to work with me

- Before each milestone, post a short plan; after, a summary + what to test.
- Ask before: adding dependencies beyond the stack above, changing contract rules in Section 6, deploying to mainnet.
- Put every address in `/shared/addresses.ts` with a comment citing where it was verified.
- Write tests first for contract money flows.
- Keep a `BUILD_LOG.md` with one dated entry per working session — I use it for build-in-public posts.
