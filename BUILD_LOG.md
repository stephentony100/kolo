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

## 2026-11-26 (cont.) — Day 2: the web app

**Goal:** a phone-first app where someone opens a WhatsApp link and is in a stock-paying savings circle in two taps.

**Done:**
- Next.js app: welcome, onboarding (eligibility and "what's a tokenized stock"), deposit (address, QR code, Base-network warning, live balance that notices money arriving), home, create circle, the circle page (invite, waiting room, live rounds, contribute, organizer "send them USDC", payout history), stock info, installable PWA.
- Design: indigo from *adire* cloth, gold only for "money arriving", a rotation ring showing whose turn it is, and type that reads well on cheap screens. Stocks show as ticker monograms, because issuer-hosted logos sit on domains some networks block.
- Ran the whole loop in a browser against a Base mainnet fork with our contracts. A circle was created and two members joined from the invite link (one tap each). Everyone paid round 1, and the $15 pot was bought into real NVDA and AAPL on Aero. Home now shows $14.97 in stocks.
- Every app transaction carries our ERC-8021 Builder Code. Checked in raw onchain calldata.

**Found along the way:**
- Aero's fee hook reverts (`IG`) when a swap is sent with only the estimated gas, so swaps need headroom over the estimate. The executor adds 50%; still to check for vault deposits sent from users' own wallets.
- wagmi's dev wallet sends transactions to the chain's default RPC, not the configured one, and anvil fills in a block-sized gas limit when estimation fails. Both were local-only traps, now handled.
- The invite page's Join button sat below the fold on a phone. It's now pinned above the nav.

**Post idea:** "Day 2 of Kolo, night shift: the app is alive. Open a WhatsApp link, tap Join, and your ajo pot arrives as real tokenized $NVDA and $AAPL on @base (mainnet fork for now). [screen recording]"

**Next:** the agent (round execution, notifications), goals/autosave UI, then mainnet with tiny caps.

## 2026-11-26 (cont.) — Day 2: the agent

**Goal:** circles and autosaves that run themselves, safely, and tell people what's happening.

**Done:**
- `agent/`: one always-on Node process.
  - It indexes contract events and decides each circle's next step: finalize after grace, execute at the deadline, settle late payments, close.
  - It runs due autosaves and sends web-push notifications.
  - It serves a small API for "my circles", `/stats` and "why is my payout waiting".
- **NAV-aware execution:** every buy is quoted on Aero, then checked against Coinbase's Chainlink reference price.
  - If the market is closed, the price is paused, or the exchange is more than 1% off, it waits and says why ("US market closed. Waiting for a fresh price before buying.").
- On a Base fork, the agent ran a circle by itself:
  - It finalized round 1 after the grace period.
  - It reminded only the member who hadn't paid, executed round 2 at the deadline ($10 → NVDA + AAPL), then used that member's deposit to cover their miss.
  - It ran a $5/week autosave into NVDA.
- Got our Builder Code (`bc_rr5smzgt`) from Base's no-login API for the agent's wallet. Verified in raw calldata that the agent's own transactions carry it.
- Web:
  - Gas sponsorship now goes through our own `/api/paymaster` proxy. CDP's docs say the paymaster URL must never reach the browser. The proxy only sponsors Kolo contracts, USDC approvals to them, and small USDC transfers, and it rate-limits per IP.
  - New "Turn on reminders" opt-in (with the iPhone "Add to Home Screen" hint).
  - Payout-waiting reasons now show in the app.
  - New public `/stats` page.

**Post idea:** "Day 2, part 3: Kolo's agent now runs savings circles on its own. At each deadline it prices the pot against Coinbase's reference price for tokenized $NVDA/$AAPL on @base, buys only if the exchange is within 1%, and otherwise waits and tells you why. No AI touching money: deterministic keeper, receipts onchain."

**Next:** goals and autosave screens, then mainnet with tiny caps (needs the paymaster URL and a go-ahead).

## 2026-11-26 (cont.) — Day 2: personal goals

**Goal:** the single-player layer from the brief (Target, Autosave, Lock), so people save between circle payouts too.

**Done:**
- **Create goal** (`/goals/new`): pick up to 4 stocks; optionally aim for 0.1–1 share (with today's cost and the beta limit shown), add money now, autosave $2/$5/$10 weekly to monthly, and lock for 3 months to 2 years (with a plain warning that prices can fall while locked). It all goes in one batch, so there's one confirmation on a smart wallet.
- **Goal detail** (`/g/[id]`): what it's worth vs what you've put in, a progress bar toward the target, holdings, Add money, autosave (pause, resume, change, turn off, "approved for N more"), and withdraw-and-close (or "Locked until …").
- **Home** lists goals and now counts stocks held in goals in "Saved in stocks". The nav gained "New goal".
- The NAV-aware quote (Aero minus 10 bps, must clear the contract's Chainlink floor) moved to `shared/`. The app quotes your own deposits exactly as the agent quotes its buys, and when the market is closed it says so instead of letting a deposit fail.
- The agent stops autosaving into a goal that has hit the $50 beta limit and tells the owner. It also serves `/goals` for the home screen.

**Caught before it shipped:** the USDC approval to the vault is shared by all of a person's goals. Setting an exact approval for a manual deposit would have silently wiped another goal's autosave budget, so approvals are only ever raised by what an action needs (unit-tested). A target cost estimate now rounds up, so it never understates what a share costs.

**Not yet verified:** a user's own wallet sending a vault deposit. That swap goes through Aero's fee hook, which reverted the agent's swaps on the bare gas estimate. Next step: check it on the fork, then on mainnet with $1.

**Post idea:** "Kolo now has goals: 'save toward 0.25 of an NVDA share', autosave $5 a week, or lock it for a year. Same rule as the circles: every buy is checked against Coinbase's reference price for the tokenized stock on @base, and if the market's closed we wait instead of overpaying."

## 2026-11-26 (cont.) — Day 2: end to end

**Goal:** a product someone can test from sign-up to payout without me in the loop.

**Done:**
- Ran the goals flow in a browser. It found the biggest bug of the day: **every goal deposit from a user's own wallet reverted.** Aero's fee hook needs more gas when a swap is actually mined than when it's simulated, and wallets size gas from the simulation (711k estimated, ~740k needed). The contracts now require 750k of gas before each swap. Every wallet's estimate then comes out big enough, and users still pay only for what's used (617k).
- The app no longer says "Added" when only the approval landed, and no longer says "US market closed" while prices are still loading.
- `pnpm demo`: one command forks Base, deploys, funds four test accounts, and starts the app and the agent. TESTING.md walks through everything.
- Ran the TESTING.md circle walkthrough end to end: three rounds, a missed payment covered by the deposit, and the circle closing on its own.
- New Account page: collect stuck payouts, remove leftover approvals, sign out. Also friendly 404 and error screens.
- DEPLOY.md and `scripts/mainnet-env.mjs` for going live.

**Post idea:** "Found it by actually using it: every goal deposit on Kolo was failing because Aero's fee hook needs ~4% more gas when mined than when simulated, and wallets trust the simulation. One line in the contract (a gas floor before each swap) makes every wallet's estimate right, at zero extra cost to users. Test your money paths in a real browser, not just in unit tests. #BuildOnBase"

**Next:** mainnet beta with $50/$2,000 caps, once the deploy prerequisites are in place.

## 2026-11-26 (cont.) — Day 2: hardening before mainnet

**Done:**
- An independent security review of the contracts found nothing Critical or High, and no way to take or redirect anyone's money. Two Medium issues and two cheap Lows are fixed, each with a regression test:
  - Anyone could block all new circles by creating empty ones. Cap space is now reserved per member as they join, every member pays a deposit, and stale unstarted circles can be cleared after 14 days.
  - If a stock could never be bought again, a circle's money would be stuck forever. New escape hatch: after 14 days stuck, the circle ends, pots are paid in USDC and deposits come back.
  - Deadlines are now Mon–Wed, so missed-payment cover never waits out a weekend.
  - Editing an autosave can no longer make it run twice in one period.
- A real deploy caught that the circles contract had grown past Ethereum's 24 KB contract size limit. Switched the compiler to `via_ir` (22.6 KB now) and added a test so it can't slip again.
- Testing on the fork caught a join stuck forever on wallets that can't batch. "Join" was sent before its "approve" had landed, so its gas estimate failed. The app now sends those steps one at a time.
- README for judges. The agent now alerts an operator when it's low on gas, failing, or stuck, and `/health` returns 503 so the host restarts it.

**Post idea:** "Before Kolo touches real money: an independent review of our contracts (no critical or high issues), 4 fixes with regression tests, an escape hatch so no circle's money can ever be stuck, and an agent that calls for help when it's low on gas. Building a savings app means planning for the bad day. #BuildOnBase"
