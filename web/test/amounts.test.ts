import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SHARES, checkUsd, parseShares, sharesErrorMessage, usdErrorMessage } from "../src/lib/amounts.ts";
import { SHARE, TARGET_OPTIONS, autosaveEvery, autosaveSentence } from "../src/lib/goals.ts";
import { usdAmount } from "../src/lib/format.ts";

const USD = 1_000_000n;

const raw = (r: ReturnType<typeof checkUsd> | ReturnType<typeof parseShares>) => (r.ok ? r.raw : r.error);

test("dollars parse exactly to USDC raw units", () => {
  assert.equal(raw(checkUsd("3.50")), 3_500_000n);
  assert.equal(raw(checkUsd("3.5")), 3_500_000n);
  assert.equal(raw(checkUsd("4")), 4n * USD);
  assert.equal(raw(checkUsd("4.")), 4n * USD);
  assert.equal(raw(checkUsd(" $4.10 ")), 4_100_000n);
  assert.equal(raw(checkUsd("$ 12")), 12n * USD);
  assert.equal(raw(checkUsd("0.29", { min: 0n })), 290_000n); // 0.29 * 1e6 is 289999.99... in floats
  assert.equal(raw(checkUsd("1.10")), 1_100_000n);
});

test("presets go through the same parser", () => {
  assert.equal(raw(checkUsd("2")), 2n * USD);
  assert.equal(raw(checkUsd("5")), 5n * USD);
  assert.equal(raw(checkUsd("10")), 10n * USD);
});

test("bad dollar input is rejected", () => {
  assert.equal(raw(checkUsd("")), "empty");
  assert.equal(raw(checkUsd("   ")), "empty");
  assert.equal(raw(checkUsd("$")), "empty");
  for (const s of ["abc", "-5", "1e3", "1,000", "3.5.0", ".", "5$", "0x10", "Infinity", "NaN"]) assert.equal(raw(checkUsd(s)), "invalid", s);
  assert.equal(raw(checkUsd("3.505")), "precision");
});

test("dollar minimum is $1", () => {
  assert.equal(raw(checkUsd("0")), "min");
  assert.equal(raw(checkUsd("0.99")), "min");
  assert.equal(raw(checkUsd("1")), USD);
  assert.equal(raw(checkUsd(".5")), "min");
});

test("dollars are checked against balance, then cap", () => {
  assert.equal(raw(checkUsd("3.50", { balance: 3_500_000n })), 3_500_000n);
  assert.equal(raw(checkUsd("3.51", { balance: 3_500_000n })), "balance");
  assert.equal(raw(checkUsd("20", { balance: 100n * USD, cap: 15n * USD })), "cap");
  assert.equal(raw(checkUsd("15", { balance: 100n * USD, cap: 15n * USD })), 15n * USD);
  assert.equal(raw(checkUsd("60", { balance: 10n * USD, cap: 50n * USD })), "balance");
  // unknown balance / cap: not checked
  assert.equal(raw(checkUsd("60")), 60n * USD);
  // a goal at the cap can take nothing
  assert.equal(raw(checkUsd("1", { cap: 0n })), "cap");
});

test("dollar error messages", () => {
  assert.equal(usdErrorMessage("min"), "The smallest amount is $1.");
  assert.equal(usdErrorMessage("balance", { balance: 3_200_000n }), "That's more than your $3.20 USDC.");
  assert.equal(usdErrorMessage("cap", { perCap: 50n * USD, room: 50n * USD }), "During the beta a goal holds up to $50.");
  assert.equal(usdErrorMessage("cap", { perCap: 50n * USD, room: 12n * USD }), "During the beta a goal holds up to $50. This one can take $12.00 more.");
});

test("share targets parse to UI units (8 decimals), the unit targetShares is stored in", () => {
  assert.equal(raw(parseShares("0.05")), SHARE / 20n);
  assert.equal(raw(parseShares("2")), 2n * SHARE);
  assert.equal(raw(parseShares(".5")), SHARE / 2n);
  assert.equal(raw(parseShares("0.0001")), 10_000n);
  for (const o of TARGET_OPTIONS) assert.equal(raw(parseShares(o.label)), o.shares, o.label);
});

test("bad share targets are rejected", () => {
  assert.equal(raw(parseShares("")), "empty");
  assert.equal(raw(parseShares("0")), "zero");
  assert.equal(raw(parseShares("0.0000")), "zero");
  assert.equal(raw(parseShares("-1")), "invalid");
  assert.equal(raw(parseShares("one")), "invalid");
  assert.equal(raw(parseShares("$2")), "invalid");
  assert.equal(raw(parseShares("0.00005")), "precision");
  assert.equal(raw(parseShares("1000000")), MAX_SHARES);
  assert.equal(raw(parseShares("1000000.0001")), "max");
  assert.equal(sharesErrorMessage("precision"), "Use up to 4 decimal places.");
});

test("autosave wording", () => {
  assert.equal(usdAmount(5n * USD), "$5");
  assert.equal(usdAmount(3_500_000n), "$3.50");
  assert.equal(autosaveEvery(7), "weekly");
  assert.equal(autosaveEvery(14), "every 2 weeks");
  assert.equal(autosaveEvery(28), "every 4 weeks");
  assert.equal(
    autosaveSentence("$5", 7, ["NVDA"]),
    "Every week Kolo takes $5 of your USDC and buys NVDA. If the market's closed or your balance is short, it waits and tells you. It never takes more than this.",
  );
  assert.match(autosaveSentence("$4", 28, ["NVDA", "AAPL", "TSLA"]), /^Every 4 weeks Kolo takes \$4 of your USDC and buys NVDA, AAPL and TSLA\./);
  assert.match(autosaveSentence(undefined, 14, ["NVDA", "AAPL"]), /^Every 2 weeks Kolo takes the amount you choose of your USDC and buys NVDA and AAPL\./);
});
