# Kolo agent

One always-on Node process: a deterministic keeper for savings circles and autosaves, an event indexer,
web-push notifications, and a small read API for the web app. No LLM is involved in moving money.

Every tick (default 60s):
1. **Index** new KoloCircles/KoloVault events (chunked `eth_getLogs`, Base has 200 ms blocks) into `DATA_DIR/state.json`.
2. **Circles**: for each active circle, take the single next action (`src/decide.ts`, unit-tested):
   finalize the previous round after the 48h grace → execute the due round → settle catch-up payments → close.
3. **Autosave**: run any due goal autosave (checks the user's USDC balance and remaining approval first).
4. **Notify**: contribution due within 24h, payout arrived/held, missed payment, autosave done, payout waiting.

Every swap is **NAV-aware**: quote Aero's Metaquoter, shave 10 bps, and require it to clear the contract's
Chainlink-based floor. Stale or paused prices, or a DEX more than 1% away from NAV, mean *wait* (the reason is
exposed at `GET /status?key=circle:<id>:round:<r>` and shown in the app). Swaps are sent with 150% of the gas
estimate (Aero's fee hook reverts with `IG` on the bare estimate). All agent transactions carry the Builder
Code via the wallet client's ERC-8021 `dataSuffix`.

## Run
```bash
pnpm --filter @kolo/agent test           # decision-logic unit tests
node src/main.ts --local                 # against the anvil fork (see scripts/dev-chain.ts)
node src/main.ts --local --once          # one tick
node src/main.ts                         # mainnet, needs .env (see .env.example)
```

## API
| Method | Path | |
|---|---|---|
| GET | `/health` | last indexed block and tick |
| GET | `/circles?member=0x…` | circle ids for an address |
| GET | `/payouts?circle=<id>` | a circle's payouts, in round order |
| GET | `/payouts/recent?limit=<n>` | newest payouts across all circles (n ≤ 50), with block times |
| GET | `/missed?circle=<id>` | a circle's missed contributions |
| GET | `/stats` | traction counters (for `/stats` in the web app) |
| GET | `/status?key=…` | why a payout/autosave is waiting |
| GET | `/push/key` | VAPID public key |
| POST | `/push/subscribe` | `{ address, subscription }` |
| POST | `/push/unsubscribe` | `{ endpoint }` |
| POST | `/gas/request` | `{ address }`: send a new user a few cents of ETH for network fees (see below) |

## Gas starter
Stopgap while the CDP paymaster is off: a signed-in user who holds at least `GAS_STARTER_MIN_USDC` and less than
`GAS_STARTER_THRESHOLD_WEI` of ETH gets `GAS_STARTER_WEI` from the executor, at most once per
`GAS_STARTER_COOLDOWN_S` per address and `GAS_STARTER_DAILY_CAP` per 24 h overall, and never if the executor would
drop below `GAS_STARTER_RESERVE_WEI` (at least `LOW_GAS_WEI`; refusing raises an operator alert), and never to a
recipient whose transfer needs over 100k gas. `GAS_STARTER_IP_LIMIT` requests per IP (IPv6: per /64) per hour. Answers: `sent` (with `tx`), `pending`, `not_needed`, `not_eligible` (`low_usdc`, `recently_sent`, `unsupported_wallet`),
`unavailable` (`daily_cap`, `low_reserve`), `busy`, `failed`; 400 on a bad address, 429 when rate limited.
`GAS_STARTER_DAILY_CAP=0` turns it off. Totals are in `/stats` under `gasStarters`.

## Executor key
A dedicated hot wallet that only holds a little ETH for gas and has only the executor role. It can trigger
payouts but cannot redirect funds: outputs always go to the round's recipient or the goal owner.
