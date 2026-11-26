// Fails if any file except the write hook sends transactions directly, so no write can skip the
// builder-code suffix. Wire into CI / pre-commit: pnpm --filter @kolo/web check:writes
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const allowed = new Set([join("src", "hooks", "useKoloWrite.ts")]);
const forbidden =
  /\b(useWriteContract|useWriteContractSync|useSendTransaction|useSendTransactionSync|useSendCalls|useSendCallsSync|writeContract|sendTransaction|sendCalls|wallet_sendCalls|eth_sendTransaction)\b/;

const offenders = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name)) {
      const rel = relative(root, p);
      if (allowed.has(rel) || rel.startsWith("scripts" + sep)) continue;
      readFileSync(p, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (forbidden.test(line)) offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
        });
    }
  }
}
walk(join(root, "src"));

if (offenders.length) {
  console.error("Direct transaction sends found. Use useKoloWrite() so the builder code is attached:\n");
  console.error(offenders.join("\n"));
  process.exit(1);
}
console.log("check:writes OK — all writes go through useKoloWrite");
