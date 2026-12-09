// Local fork only: seed realistic data so every screen has something to show.
//   node scripts/dev-seed.ts
// Dev 0 (0xf39F…) organizes "Yaba Girls Ajo" ($5 weekly, 4 members, NVDA + AAPL; started, round 1 part-paid) and
// "Office Esusu" ($5, waiting for members), and owns a 0.25-NVDA goal. Devs 2, 3 and 4 are the other members.
import fs from "node:fs";
import { createPublicClient, createWalletClient, encodeFunctionData, http, parseAbi, decodeEventLog, type Address, type Hex } from "viem";
import { base } from "viem/chains";
import { koloCirclesAbi, koloVaultAbi } from "../../shared/src/abis.ts";
import { BASE_MAINNET } from "../../shared/src/addresses.ts";

const RPC = process.env.LOCAL_RPC_URL ?? "http://127.0.0.1:8545";
const pub = createPublicClient({ chain: base, transport: http(RPC) });
const wallet = createWalletClient({ chain: base, transport: http(RPC) });
const d = JSON.parse(fs.readFileSync(new URL("../../shared/deployments/local.json", import.meta.url), "utf8"));
const CIRCLES = d.circles as Address;
const VAULT = d.vault as Address;
const USDC = BASE_MAINNET.USDC as Address;
const erc20 = parseAbi(["function approve(address,uint256) returns (bool)"]);

const DEV0: Address = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const DEV2: Address = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const DEV3: Address = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";
const DEV4: Address = "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65";
const AAPL = 0, NVDA = 9; // indices in shared STOCKS

async function send(from: Address, to: Address, data: Hex) {
  const hash = await wallet.sendTransaction({ account: from, to, data, chain: base, gas: 3_000_000n });
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`tx from ${from} to ${to} reverted`);
  return r;
}
const approve = (from: Address, spender: Address, amount: bigint) =>
  send(from, USDC, encodeFunctionData({ abi: erc20, functionName: "approve", args: [spender, amount] }));
const circles = (from: Address, functionName: string, args: unknown[]) =>
  send(from, CIRCLES, encodeFunctionData({ abi: koloCirclesAbi, functionName, args } as never));
const vault = (from: Address, functionName: string, args: unknown[]) =>
  send(from, VAULT, encodeFunctionData({ abi: koloVaultAbi, functionName, args } as never));

async function createCircle(name: string, contribution: bigint, maxMembers: number, basket: number[]): Promise<bigint> {
  await approve(DEV0, CIRCLES, contribution);
  const r = await circles(DEV0, "createCircle", [
    {
      contribution,
      period: 7 * 86400,
      maxMembers,
      depositRounds: 1,
      stockIdx: basket,
      weightsBps: basket.length === 2 ? [5000, 5000] : [10000],
      organizerJoins: true,
      name,
    },
  ]);
  for (const log of r.logs) {
    try {
      const ev = decodeEventLog({ abi: koloCirclesAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "CircleCreated") return (ev.args as { id: bigint }).id;
    } catch {}
  }
  throw new Error("no CircleCreated event");
}

async function join(member: Address, id: bigint, deposit: bigint) {
  await approve(member, CIRCLES, deposit);
  await circles(member, "join", [id]);
}

/** Next Mon–Wed 20:00 UTC at least a day away (the contract only accepts Mon–Thu first deadlines). */
async function firstDeadline(): Promise<number> {
  const now = Number((await pub.getBlock()).timestamp);
  const dayStart = Math.floor(now / 86400) * 86400;
  for (let k = 1; k <= 14; k++) {
    const t = dayStart + k * 86400 + 20 * 3600;
    const dow = (Math.floor(t / 86400) + 4) % 7;
    if (dow >= 1 && dow <= 3 && t >= now + 86400) return t;
  }
  throw new Error("no deadline");
}

const FIVE = 5_000_000n;

if (process.argv[2] !== "--skip-first") {
  const yaba = await createCircle("Yaba Girls Ajo", FIVE, 4, [NVDA, AAPL]);
  for (const m of [DEV2, DEV3, DEV4]) await join(m, yaba, FIVE);
  await circles(DEV0, "start", [yaba, await firstDeadline()]);
  for (const m of [DEV2, DEV3]) {
    await approve(m, CIRCLES, FIVE);
    await circles(m, "contribute", [yaba, 0]);
  }
  console.log(`Yaba Girls Ajo #${yaba}: started, 2 of 4 paid round 1 (dev 0 still owes)`);
}

// $5 x 5 members: each member reserves contribution + deposit, so this fills the $50 beta cap exactly
const office = await createCircle("Office Esusu", FIVE, 5, [NVDA]);
for (const m of [DEV2, DEV3]) await join(m, office, FIVE);
console.log(`Office Esusu #${office}: 3 of 5 joined`);

const goalId = ((await pub.readContract({ address: VAULT, abi: koloVaultAbi, functionName: "goalCount" })) as bigint) + 1n;
await vault(DEV0, "createGoal", [[NVDA], [10000], 25_000_000n, 0]);
await approve(DEV0, VAULT, 40_000_000n);
try {
  await vault(DEV0, "deposit", [goalId, 15_000_000n, [0n]]);
  console.log(`Goal #${goalId}: 0.25 NVDA, $15 in`);
} catch {
  console.log(`Goal #${goalId}: 0.25 NVDA, created empty (prices not fresh enough to buy right now)`);
}
