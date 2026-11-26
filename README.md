# Kolo: save with your people, get paid in US stocks

**Kolo is an ajo / esusu savings circle on Base whose payouts are tokenized US stocks.** A group agrees on an
amount, say $5 a week. Everyone contributes USDC each round, and when it's your turn the pot arrives in your
account as shares of companies like NVIDIA and Apple. Between payouts you can save on your own too: aim for a
fraction of a share, autosave a few dollars a week, or lock savings away.

Built for young Nigerians and Africans who already save in ajo circles and on PiggyVest, but can't easily
buy US stocks. They join from a WhatsApp link, sign up with Face ID, and never see a seed phrase or pay gas.

> Tokenized stocks are issued by Coinbase and only available outside the United States. They track the price
> of the underlying share and don't carry voting rights. Stocks can go down as well as up. Kolo pays no
> interest and promises no returns.

Entry for Base's **Stocks Maxxing Season**, Meme & Community Economies track (with an agentic-finance angle).

## How it works

**Circles** (`KoloCircles`)
1. An organizer creates a circle: name, contribution, frequency, size, and the basket the pot buys
   (e.g. 50% NVDA / 50% AAPL). Everyone puts down a security deposit of one
   contribution when they join.
2. Members join from the invite link in one tap: approve + join is one batched, gas-free confirmation.
3. Each round, members contribute USDC. At the deadline the pot is swapped into the basket and **sent straight
   to that round's recipient**. Deadlines fall Monday to Wednesday so payouts and missed-payment cover never sit through a weekend close.
4. Missed payments: after a 48h grace period a member's deposit covers them. A member who is behind has their
   own payout bought and *held* until they catch up. At the end, leftover deposits are refunded, and stock still
   held for members who never caught up is shared among the members who paid.
5. Escape hatch: if a basket stock can't be bought for two weeks (say its price feed is frozen for good), anyone
   can end the circle: each round's collected money goes to its recipient in USDC and deposits come back.

**Goals** (`KoloVault`): Target ("0.25 shares of NVDA" with a progress bar), Autosave (a capped amount per
period, pulled by the agent from a bounded approval), and Lock (no withdrawal before a chosen date).

**The agent** (`/agent`) is a deterministic keeper; no AI touches money. Every minute it indexes events,
runs due rounds and autosaves, sends reminders and payout notifications, and watches itself (low gas,
failures, stuck jobs). Every buy is **NAV-aware**: it quotes Aero, shaves 10 bps, and must clear a floor
from Coinbase's Chainlink reference price. If the US market is closed, a price feed is paused, or the
exchange is more than 1% off, it **waits and tells people why** instead of overpaying.

## Built on Base

| | |
|---|---|
| Tokenized stocks | Coinbase B20 stock tokens on Base (13 supported, each with a NAV feed and an Aero USDC pool) |
| Pricing safety | Chainlink NAV feeds via Coinbase's oracle registry; per-swap floor, staleness and pause checks |
| Swaps | Aero (Aerodrome) Slipstream CL pools |
| Accounts | Base Account passkey smart wallets: Face ID sign-up, batched calls |
| Gas | CDP Paymaster through our own allowlisting proxy (`/api/paymaster`); users never need ETH |
| Attribution | ERC-8021 Builder Code **`bc_rr5smzgt`** on every app and agent transaction |

## Safety

- **Non-custodial:** money is only ever in users' wallets or in contract ledgers for a specific circle or
  goal. There is no admin withdrawal and no upgrade path.
- **Every swap has a floor** computed onchain from the NAV feed (default ≤1% slippage), and waits on stale or
  paused prices. The executor key can trigger payouts but can't redirect funds or set a worse price.
- **Per-circle / per-goal accounting**: payouts never use `balanceOf(this)`, and this is checked by invariant tests.
- **Launch caps:** $50 per circle or goal and $2,000 in total. Caps can only be lowered. Cap space is
  reserved per member as they join (each join pays a real deposit), so empty circles can't squat on it, and
  unstarted circles can be cleared by anyone after 14 days.
- **Independent security review** before launch: no critical or high findings; the medium and the cheap low
  ones are fixed with regression tests (`test_M1_*`, `test_M2_*`, `test_L1_*`, `test_L2_*`).
- **Pause** stops new circles, joins and goal deposits only; contributions, payouts, refunds and withdrawals
  keep working.
- **Bounded approvals** only: the app never asks for unlimited USDC.

## Repo

| Path | What |
|---|---|
| `contracts/` | Solidity (Foundry): `KoloBase`, `KoloCircles`, `KoloVault`. Unit, fuzz, invariant and Base-fork tests |
| `agent/` | Node keeper + indexer + web push + read API (`/health`, `/stats`, `/circles`, `/goals`) |
| `web/` | Next.js PWA (mobile-first), wagmi + Base Account |
| `shared/` | Addresses (each with where it was verified), stock list, ABIs, shared NAV-aware pricing |
| `PROJECT_BRIEF.md` · `SPIKE_RESULTS.md` · `BUILD_LOG.md` | Spec, day-1 feasibility spike, daily build log |
| `TESTING.md` · `DEPLOY.md` | End-to-end walkthrough, mainnet runbook |

## Run it

Needs Node 24+, pnpm, and Foundry (v1.9+, for B20 precompiles on a Base fork).

```bash
pnpm install
pnpm demo        # forks Base mainnet, deploys, funds 4 test accounts, starts the app + agent
```

Open http://localhost:3000 at phone width and follow **TESTING.md**. A dev bar switches between test accounts
and moves time forward, so you can run a whole circle in a few minutes with real stocks and real pools.

```bash
cd contracts && forge test                  # unit, fuzz, invariant + fork tests against Base mainnet
cd agent && pnpm test                       # keeper decisions, alerts
cd web && pnpm test && pnpm check:writes    # sponsorship rules, goal maths; every write carries the Builder Code
```

## Deployments

Base mainnet (beta): addresses are published in `shared/deployments/base.json` after the launch deploy
(see DEPLOY.md). Traction is public at `/stats` in the app, computed from onchain events.
