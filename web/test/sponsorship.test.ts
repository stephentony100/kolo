process.env.NEXT_PUBLIC_CIRCLES_ADDRESS = "0x7679D40aA37eB000AAbAED470DB7ba59334Fd594";
process.env.NEXT_PUBLIC_VAULT_ADDRESS = "0x361bB3AB969F78934f25F9F2C9954efcBcb8F73F";

import { test } from "node:test";
import assert from "node:assert/strict";
import { concat, encodeFunctionData, erc20Abi, parseAbi } from "viem";
import { Attribution } from "ox/erc8021";

const { decodeCalls, rejectReason } = await import("../src/lib/sponsorship.ts");

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const CIRCLES = process.env.NEXT_PUBLIC_CIRCLES_ADDRESS as `0x${string}`;
const STRANGER = "0x000000000000000000000000000000000000bEEF";
const wallet = parseAbi(["function executeBatch((address target, uint256 value, bytes data)[] calls)"]);
const approve = (spender: `0x${string}`, amt: bigint) => encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, amt] });
const transfer = (to: `0x${string}`, amt: bigint) => encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, amt] });
const batch = (calls: { target: `0x${string}`; value: bigint; data: `0x${string}` }[]) =>
  concat([encodeFunctionData({ abi: wallet, functionName: "executeBatch", args: [calls] }), Attribution.toDataSuffix({ codes: ["bc_rr5smzgt"] })]);

test("decodes a smart-wallet batch even with the ERC-8021 suffix appended", () => {
  const calls = decodeCalls(batch([{ target: USDC, value: 0n, data: approve(CIRCLES, 5_000_000n) }, { target: CIRCLES, value: 0n, data: "0x1234" }]));
  assert.equal(calls?.length, 2);
});

test("sponsors Kolo actions", () => {
  assert.equal(rejectReason({ target: USDC, value: 0n, data: approve(CIRCLES, 5_000_000n) }), null);
  assert.equal(rejectReason({ target: CIRCLES, value: 0n, data: "0xdeadbeef" }), null);
  assert.equal(rejectReason({ target: USDC, value: 0n, data: transfer(STRANGER, 5_000_000n) }), null);
});

test("refuses everything else", () => {
  assert.match(rejectReason({ target: STRANGER, value: 0n, data: "0x" })!, /not a Kolo contract/);
  assert.match(rejectReason({ target: USDC, value: 0n, data: approve(STRANGER, 1n) })!, /only sponsored for Kolo/);
  assert.match(rejectReason({ target: USDC, value: 0n, data: transfer(STRANGER, 50_000_001n) })!, /too large/);
  assert.match(rejectReason({ target: CIRCLES, value: 1n, data: "0x" })!, /ETH/);
  assert.equal(decodeCalls("0x12345678"), null);
});
