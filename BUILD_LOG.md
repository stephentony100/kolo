# Build Log

## 2026-11-25 — Day 1: can a smart contract hold tokenized stocks?

**Goal:** before writing any contracts, prove the core assumption: a Kolo contract can receive USDC, buy a Coinbase tokenized stock on Base, hold it, and pay it out to a member.

**Result: yes.** Full write-up in `SPIKE_RESULTS.md`.

- Coinbase stocks on Base are B20 tokens, which are native precompiles with no contract bytecode. Transfers are policy-gated, but every stock uses one shared policy that a brand-new address passes. Contracts are fine.
- Simulated the full flow on live mainnet state: 100 USDC → contract → Aero swap → **0.6688 NVDAc** → member wallet → onward. Every step succeeded.
- Found where the liquidity is: **Aero** (Aerodrome's successor) CL pools. Out of 14 stocks with a Chainlink NAV feed, 13 have a deep USDC pool.
- Price check: a **$1000 buy lands within ±0.4% of the Chainlink NAV** on every supported stock, even after US market close.
- Feeds turned out to be 24/5, not market-hours only. "Waiting for market open" is mostly a weekend thing.
- Scaffolded the monorepo (`/contracts /web /agent /shared`). Every verified address is in `shared/src/addresses.ts`, with a source note on each line.

**Build-in-public post idea:** "Day 1 of building Kolo, ajo savings circles that pay out in US stocks on @base. Today we proved a smart contract can buy and hold tokenized $NVDA: 100 USDC → 0.6688 NVDA within 0.2% of the Chainlink NAV. Next: the circle contract."

**Next:** install Foundry v1.9.0+ and turn the simulation into real fork tests. Then build `KoloVault` and `KoloCircles`, tests first.

## 2026-11-26 — Day 2: the contracts

**Goal:** turn the approved design into contracts, tests first: `KoloCircles` (savings circles) and `KoloVault` (personal goals).

**Done:**
- `KoloBase`: shared swap-safety core. Every buy must clear a floor computed from the Chainlink price (normalized across USDC, feed and token decimals). If the price is stale (more than 25h old) or Coinbase's oracle registry reports it paused, the round waits instead of trading.
- `KoloCircles`: one registry for all circles, with strict per-circle ledgers.
  - Deadlines fall Mon–Thu only, followed by a 48h grace period.
  - Optional security deposits cover missed rounds.
  - Members who are behind have their payout held in stock, and get it back the moment they catch up.
  - When a circle ends, stock held for defaulters goes to the members who paid.
  - Launch caps are $50 per circle and $2,000 overall.
- `KoloVault`: Targets, Locks and Autosave. The executor can only ever pull the user's own per-period amount into the user's own goal.
- **70 tests passing:**
  - 64 unit, fuzz and invariant tests. Invariant: per-circle ledgers equal contract balances across 8,192 random actions.
  - 6 fork tests against Base mainnet. Real tokenized **AAPL, AMZN, ANT, CRCL, GOOGL, INTC, META, MSFT, MSTR, NVDA, SNDK, SPCX and TSLA** were bought through Aero, held by the contract, and paid out. A full 2-person circle ran end to end on real NVDA and AAPL.
- `/web`: a single `useKoloWrite` hook attaches our Builder Code to every transaction. A guard script fails the build if any other code sends one. We also showed that the obvious "capability only" approach silently loses attribution on regular wallets.

**Found:** our own ISP's DNS blocks `*.coinbase.com`, which includes the passkey sign-up popup. If target users' ISPs do the same, sign-up breaks, so this goes into the week-1 user test.

**Post idea:** "Day 2 of Kolo: our savings-circle contract just bought real tokenized $NVDA and $AAPL on a @base mainnet fork and paid them out to the member whose turn it was. Every buy is checked against the Chainlink price, and on stale prices the circle simply waits. 70 tests green."

**Next:** web app (passkey onboarding, deposit screen, create/join circle, contribute), then the agent that runs rounds.
