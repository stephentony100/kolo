#!/usr/bin/env node
// Prints the environment variables for the hosted web app and agent, from shared/deployments/base.json
// (written by contracts/script/Deploy.s.sol). Secrets are left as placeholders: fill them in on the host.
//   node scripts/mainnet-env.mjs https://kolo.example.app https://kolo-agent.example.app
import fs from "node:fs";

const [appOrigin = "https://YOUR-APP-DOMAIN", agentUrl = "https://YOUR-AGENT-DOMAIN"] = process.argv.slice(2);
const file = new URL("../shared/deployments/base.json", import.meta.url);
if (!fs.existsSync(file)) {
  console.error("shared/deployments/base.json not found. Deploy the contracts first (DEPLOY.md step 2).");
  process.exit(1);
}
const d = JSON.parse(fs.readFileSync(file, "utf8"));

console.log(`# ---- Web app (Vercel → Project → Settings → Environment Variables) ----
NEXT_PUBLIC_CHAIN=mainnet
# A paid RPC with a domain allowlist holds up better under load; if you switch, set NEXT_PUBLIC_LOG_RANGE to its eth_getLogs block limit.
NEXT_PUBLIC_RPC_URL=https://base-rpc.publicnode.com
NEXT_PUBLIC_LOG_RANGE=50000
NEXT_PUBLIC_CIRCLES_ADDRESS=${d.circles}
NEXT_PUBLIC_VAULT_ADDRESS=${d.vault}
NEXT_PUBLIC_DEPLOY_BLOCK=${d.fromBlock}
NEXT_PUBLIC_BUILDER_CODE=bc_rr5smzgt
NEXT_PUBLIC_AGENT_URL=${agentUrl}
NEXT_PUBLIC_APP_ORIGIN=${appOrigin}
NEXT_PUBLIC_SPONSORED=1
CDP_PAYMASTER_URL=<secret: CDP Portal → Paymaster → Base Mainnet endpoint>

# ---- Agent (Railway / Fly / VPS) ----
BASE_RPC_URL=<a paid Base RPC is strongly recommended>
CIRCLES_ADDRESS=${d.circles}
VAULT_ADDRESS=${d.vault}
DEPLOY_BLOCK=${d.fromBlock}
EXECUTOR_PRIVATE_KEY=<secret: from agent/.env on the machine that generated it>
BUILDER_CODE=bc_rr5smzgt
VAPID_PUBLIC_KEY=<from agent/.env>
VAPID_PRIVATE_KEY=<secret: from agent/.env>
VAPID_SUBJECT=mailto:you@example.com
WEB_ORIGIN=${appOrigin}
DATA_DIR=/data
TICK_SECONDS=60
ANTHROPIC_API_KEY=<optional: Claude-written weekly circle recaps; a plain template is used without it>
ALERT_WEBHOOK_URL=<optional: Discord or Slack incoming webhook for operator alerts>
# Gas starter: a few cents of ETH for new users while the paymaster is off (defaults; GAS_STARTER_DAILY_CAP=0 turns it off)
GAS_STARTER_WEI=50000000000000
GAS_STARTER_MIN_USDC=1000000
GAS_STARTER_THRESHOLD_WEI=10000000000000
GAS_STARTER_COOLDOWN_S=604800
GAS_STARTER_DAILY_CAP=30
GAS_STARTER_RESERVE_WEI=2000000000000000
GAS_STARTER_IP_LIMIT=30
`);
