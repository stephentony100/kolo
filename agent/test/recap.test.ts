import { test } from "node:test";
import assert from "node:assert/strict";
import { isSafeRecap, templateRecap, writeRecap, type RecapFacts } from "../src/recap.ts";

const facts: RecapFacts = {
  circleName: "Lekki girls",
  contribution: 5,
  members: 3,
  rounds: 3,
  payouts: [{ round: 1, position: 1, usd: 15, bought: [{ ticker: "NVDA", shares: 0.0495 }, { ticker: "AAPL", shares: 0.021 }], held: false }],
  next: { round: 2, dueDay: "Mon 7 Dec", paid: 1 },
  finished: false,
};

test("template states the facts plainly", () => {
  const t = templateRecap(facts);
  assert.match(t, /Lekki girls/);
  assert.match(t, /\$15\.00 bought 0\.0495 NVDA and 0\.021 AAPL for member 1/);
  assert.match(t, /1 of 3 paid, \$5\.00 each, due Mon 7 Dec/);
  assert.ok(isSafeRecap(t, facts), "the template must pass its own rules");
});

test("held payouts and quiet weeks", () => {
  const t = templateRecap({ ...facts, payouts: [{ ...facts.payouts[0], held: true }] });
  assert.match(t, /held for member 1 until they catch up/);
  assert.match(templateRecap({ ...facts, payouts: [] }), /No payout this week/);
});

test("copy rules reject promises, advice, predictions and voting rights", () => {
  for (const bad of [
    "Great week! Your returns are looking strong with NVDA.",
    "Member 1 got $15.00 of NVDA. You should buy more NVDA next week.",
    "NVDA will rise soon, so member 2 is lucky to be next.",
    "Member 1 now has voting rights in NVDA.",
    "Earn interest while you save with $5.00 a week.",
  ]) {
    assert.equal(isSafeRecap(bad, facts), false, bad);
  }
});

test("copy rules reject invented tickers or amounts", () => {
  assert.equal(isSafeRecap("Member 1 received $15.00 of NVDA and TSLA this week. Nice one.", facts), false);
  assert.equal(isSafeRecap("Member 1 received $20.00 of NVDA this week, well done everyone.", facts), false);
  assert.equal(
    isSafeRecap("Member 1 received the $15.00 pot as NVDA and AAPL this week. Round 2 is collecting $5.00 each.", facts),
    true,
  );
});

test("without an API key the recap is the template", async () => {
  const saved = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    const r = await writeRecap(facts);
    assert.equal(r.ai, false);
    assert.equal(r.text, templateRecap(facts));
  } finally {
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
  }
});
