# Going live on Base mainnet (beta)

Kolo is complete and tested on a local fork (`pnpm demo`, see TESTING.md). These steps put it on Base
mainnet with the launch caps: **$50 per circle or goal, $2,000 across all of Kolo**. Caps can only go down
(raising them means a redeploy).

Nothing here happens without the project owner's explicit go-ahead (PROJECT_BRIEF.md §13).

## What you need first

| Item | Who | Notes |
|---|---|---|
| **Owner wallet** address | You | Can pause new circles/goals (`setPaused`), lower caps (`lowerCaps`) and replace the executor (`setExecutor`). Cannot move anyone's money. Use a wallet you keep safe (hardware or a well-backed-up one). |
| **Deployer** wallet with ~$5 of ETH on Base | You | Any wallet; only pays deploy gas (a few cents on Base, the rest is margin). |
| **Executor** funded with ~$10 of ETH on Base | You send ETH to `0xbebDCeFf3Cf4b2a11CdF68655b612B6df78b293C` | The agent's hot wallet (key in `agent/.env`). Pays gas for payouts and autosaves. Can trigger payouts but can't redirect funds. |
| **CDP Paymaster URL** | You | portal.cdp.coinbase.com → Onchain Tools → Paymaster → **Base Mainnet**. Pays users' gas. |
| **Vercel** account | You | Hosts the web app (free tier is fine). |
| **Railway or Fly.io** account | You | Runs the agent (~$5/month). Needs a persistent volume. |
| Basescan API key (optional) | You | Verifies contract source on Basescan so anyone can read it. |

If `*.coinbase.com` doesn't load on your network, switch DNS to 1.1.1.1 first: the passkey wallet and the
CDP portal both live there.

## Steps

**1. Final checks** (local)
```bash
cd contracts && forge test            # all unit, invariant and fork tests
cd ../agent && pnpm test && cd ../web && pnpm test && pnpm check:writes
```

**2. Deploy the contracts**
```bash
cd contracts
cast wallet import kolo-deployer --interactive        # paste the deployer key once; stored encrypted
OWNER=0xYourOwnerWallet EXECUTOR=0xbebDCeFf3Cf4b2a11CdF68655b612B6df78b293C \
  forge script script/Deploy.s.sol --rpc-url https://mainnet.base.org \
  --account kolo-deployer --broadcast --verify --etherscan-api-key $BASESCAN_KEY
```
This writes `shared/deployments/base.json`. Commit it: the addresses are public.

**3. Paymaster allowlist** (CDP Portal → Paymaster → Base Mainnet → Configuration)
Allow exactly these contracts: KoloCircles, KoloVault (from `base.json`) and USDC
`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`. Set a per-user limit (e.g. $1/day). Our `/api/paymaster`
proxy enforces the same allowlist as a second layer.

**4. Print the environment variables**
```bash
node scripts/mainnet-env.mjs https://<your-app-domain> https://<your-agent-domain>
```

**5. Agent** (Railway: New project → Deploy from GitHub repo → Dockerfile path `agent/Dockerfile`)
Add a volume mounted at `/data`, paste the agent variables (fill in the secrets), set the health check path
to `/health`, deploy, then open `https://<agent-domain>/health`: it should show the latest block.

**Alerts.** The agent posts to `ALERT_WEBHOOK_URL` (a Discord channel webhook is easiest) when the executor
is low on ETH, when checks keep failing, or when a payout keeps erroring for over an hour. A frozen agent
can't report itself, so also add a free uptime monitor (e.g. UptimeRobot) on `/health`: it returns **503**
when the agent is stuck or failing, which also makes Railway restart it.

**6. Web app** (Vercel: Import repo → Root Directory `web` → Framework Next.js)
Paste the web variables, deploy. Vercel detects the pnpm workspace on its own.

**Why the web RPC isn't `mainnet.base.org`.** It refuses `eth_getLogs` ("request limit reached"), which the app
needs whenever the agent is unreachable. The web reads history from the agent first and falls back to logs in
`NEXT_PUBLIC_LOG_RANGE`-block windows (publicnode allows 50,000; Base makes ~432k blocks a day).

**7. Smoke test with $1** (on your phone, see TESTING.md "Mainnet beta")

## Rollback

The owner calls `setPaused(true)` on both contracts (e.g. on Basescan → Write Contract): new circles, joins and goal deposits stop. Contributions, payouts,
withdrawals and refunds keep working, so nobody's money gets stuck. There is no admin withdrawal and no
upgrade path, by design.
