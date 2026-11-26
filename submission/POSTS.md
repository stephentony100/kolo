# X posts (drafts)

Judging is 25% build-in-public. Post daily from now to Dec 12, always from real progress. `[brackets]` are
things to fill in with real numbers or links on the day. **Never round up or invent numbers.** Each post is
under 280 characters unless marked as a thread.

## Submission post (with the demo video), Dec 11–12

> Kolo: your ajo, but the pot pays out in US stocks.
>
> Friends save $5 a week together, and on your turn the pot arrives as tokenized NVDA and AAPL on @buildonbase. Face ID sign-up, no gas, Kolo never holds your money.
>
> [video] [link]

**Reply under it (thread):**

1. How it works: everyone contributes USDC each round. At the deadline Kolo's agent checks Coinbase's reference price and buys the basket on Aero, only within 1% of it, then sends the shares to that round's recipient.
2. Missed payments are handled the way ajo groups already do it: a deposit covers a miss, and if you're behind, your own payout is held until you catch up.
3. Between payouts: goals. Aim for 0.25 of an NVDA share, autosave $5 a week, or lock savings until a date.
4. So far: [N] people saving, [N] circles, [N] payouts in stocks, all onchain: [stats link]. Built for #StocksMaxxing. Tokenized stocks by Coinbase; not available in the US; no voting rights; prices go down as well as up.

## Daily build-in-public posts (from BUILD_LOG.md)

**Day 1: feasibility**
> Day 1 of building Kolo for #StocksMaxxing: can a smart contract hold and pay out tokenized stocks on @buildonbase? Simulated the full flow on mainnet state: USDC in → swap on Aero → 0.67 NVDA out → sent to a member. It works. Ajo circles that pay in stocks are possible.

**Day 2: contracts**
> Day 2: Kolo's savings-circle contract just bought tokenized $NVDA and $AAPL on a Base mainnet fork and paid them to the member whose turn it was. Every buy is checked against Coinbase's reference price; if the price is stale, the circle waits. [N] tests green.

**Day 2: the app**
> Kolo, night shift: the app is alive. Open a WhatsApp link, tap Join, and your ajo pot arrives as tokenized $NVDA and $AAPL on @buildonbase. [screen recording]

**Day 2: the agent**
> Kolo's agent now runs savings circles by itself. At each deadline it prices the pot against Coinbase's reference price, buys only if the exchange is within 1%, and otherwise waits and tells you why. No AI touching money: a deterministic keeper, receipts onchain.

**Day 2: the bug only a browser found**
> Found by actually using it: every goal deposit on Kolo was failing. Aero's fee hook needs ~4% more gas when mined than when simulated, and wallets trust the simulation. Fix: a gas floor before each swap. Every wallet works, zero extra cost to users.

**Day 2: hardening**
> Before Kolo touches real money: an independent review of the contracts (no critical or high issues), 4 fixes with regression tests, an escape hatch so no circle's money can ever get stuck, and an agent that pages us when it's low on gas.

**Launch day (mainnet)**
> Kolo is live on @buildonbase mainnet (beta, $50 per circle). First real circle: [name], [N] friends, $[X]/week, paying out in tokenized [stocks]. If you run an ajo and want to try it, reply and I'll set you up.

**First real payout**
> First real Kolo payout: [member/handle, with permission] got [shares] [ticker] from their circle's pot this morning. [Basescan link] Took [N] seconds from deadline to shares in their account.

**Weekly recap feature**
> New in Kolo: every week your circle gets a short recap ("Round 2's $15 pot bought 0.05 NVDA for member 2…"). Facts come from onchain events; Claude only phrases them, and every recap is checked against our rules (no promises, no predictions) before it goes out.

**Stats**
> Kolo after [N] days: [N] people saving, [N] circles, $[X] in contributions, [N] payouts in stocks. All public, computed from onchain events: [stats link]

## Rules (from the hackathon and our brief)

- Tag @buildonbase on the submission post; include the video.
- No claims of rights the token doesn't give (no "you own Apple", no voting rights).
- No endorsement implied by Coinbase or Base.
- No metric manipulation: only real users, real numbers.
