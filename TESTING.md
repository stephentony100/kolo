# Testing Kolo end to end

Everything below runs on a **local fork of Base mainnet**: real tokenized stocks, real Aero pools, real
Chainlink prices, our contracts deployed fresh. Nothing touches real money.

## Start

```bash
pnpm demo
```

Wait for **"Kolo is running"** (about 2 minutes the first time), then open http://localhost:3000.
Use phone width: Chrome DevTools → toggle device toolbar → iPhone 12/13/14 (390 px).

The **dark bar at the top** is for testing only:
- **as dev 0 / 1 / 2 / 3** switches who you are. Each dev account starts with 500 USDC.
- **+1 day / +1 week** moves the chain's clock forward. The agent checks every 15 seconds, so payouts and
  autosaves happen within about 20 seconds of a jump.

Ctrl+C in the terminal stops everything. Run `pnpm demo` again for a clean slate.

## 1. Sign up (dev 0)

- [ ] Welcome screen → **Create account** → eligibility checkbox → explainer → lands on **Add USDC**.
- [ ] Add USDC shows your address, a QR code, the Base-only warning and a **$500.00** balance.
- [ ] Tap your address pill (top right) → **Your account**: copy address, sign out, sign back in.

## 2. A savings circle

**As dev 0 (organizer)**
- [ ] Home → **Start a circle**: name it, $5 a week, keep the security deposit, NVDA + AAPL → Review →
      **Create circle**. You land on the circle with "Your circle is ready".
- [ ] The invite card shows the link (`/c/1`) and a WhatsApp button.

**As dev 1, then dev 2** (switch in the dark bar, then open http://localhost:3000/c/1)
- [ ] The invite page shows name, amount, basket, "1 of 4 joined", and **Join and pay $5.00 deposit**
      above the fold. One tap joins.

**As dev 0**
- [ ] Open the circle → set the payout order if you like → pick the first deadline → **Start circle with 3 people**.
- [ ] Turn on reminders if your browser offers it (local push needs the agent running; it is).

**Round 1: everyone pays**
- [ ] As dev 0, dev 1 and dev 2 in turn: circle page → **Pay** for round 1.
- [ ] Rounds list shows "3 of 3 paid".
- [ ] **+1 week** (until the deadline has passed). Within ~20 s the ring turns, the payout appears under
      **Payouts**, and the round 1 recipient's Home shows NVDA + AAPL in **Saved in stocks**.

**Round 2: someone misses**
- [ ] As dev 0 and dev 1, pay round 2. **Don't** pay as dev 2.
- [ ] **+1 week**: round 2 pays out with the money that came in.
- [ ] **+1 day** twice (48 h grace): dev 2's deposit covers the miss. Members list shows **1 missed** for dev 2.

**Round 3 and close**
- [ ] Everyone pays round 3 (dev 2 has no deposit left now) → **+1 week** → last payout.
- [ ] **+1 week** twice more: the circle closes and leftover deposits come back.

## 3. Personal goals (dev 3)

- [ ] **New goal** tab: NVDA, aim for 0.25 shares (cost estimate shown), add $5 now, autosave $5 every week
      → Review → **Create goal**.
- [ ] Goal page: worth now, "You've put in $5.00", progress bar, holdings.
- [ ] **Add money** $2 → "Added". Put-in becomes $7.
- [ ] **+1 week** → within ~20 s the autosave adds $5 (put-in $12), "Next" moves a week on.
- [ ] **Pause** → **Resume** → **Change** (try $10 every 2 weeks).
- [ ] Start another goal with **Lock it away** (3 months), nothing added now → it shows
      "Locked until …" and no withdraw button.
- [ ] On the first goal, **Withdraw stocks** → confirm → the shares move to your own account (Home →
      Your stocks) and the goal disappears from the list.
- [ ] **Your account** → "USDC you've allowed Kolo to use": remove any leftover approval.

## 4. Other screens

- [ ] **Stock page**: tap a stock on Home → price, freshness, dividend multiplier note.
- [ ] **Kolo in numbers** (bottom of Home): counts update as you use the app.
- [ ] A bad link (e.g. `/c/999` or `/nope`) shows a friendly not-found screen.

## What this local setup can't show

| Not testable locally | Why | Where it gets tested |
|---|---|---|
| Passkey sign-up (Base Account) | The passkey wallet only works on real networks | Mainnet beta |
| Gas sponsorship | Needs the CDP paymaster URL | Mainnet beta |
| Push notifications on a phone | Needs HTTPS and a real device | Mainnet beta |
| "Market closed, waiting" | The fork allows 60-day-old prices so time jumps work | Contract + agent tests; mainnet on a weekend |

If something looks wrong, `.demo-logs/agent.log` shows every decision the agent made.

## Mainnet beta (after DEPLOY.md)

Real money, tiny amounts. Use your phone.

- [ ] Open the app → **Create account** → Face ID / fingerprint creates a passkey wallet. No seed phrase.
- [ ] **Add USDC**: send $3 of USDC **on Base** from an exchange or another wallet. The balance updates
      and "USDC arrived" appears.
- [ ] Start a goal: NVDA, add **$1** now, no autosave. You confirm once, **pay no gas**, and the goal shows
      shares. (This is the deposit from your own passkey wallet that the local fork can't test.)
- [ ] Open the transaction on Basescan: the input data ends in `…8021` repeated (our Builder Code).
- [ ] Turn on reminders (iPhone: Add to Home Screen first) → withdraw the goal → the shares arrive in your
      account and a notification may follow.
- [ ] With a friend: a $1 circle with 2 people, both pay, and the payout arrives at the first deadline
      (deadlines are Mon–Thu evenings, so a weekend wait is normal).
- [ ] On a Saturday evening, try adding money to a goal: it should say the US market is closed rather than fail.
