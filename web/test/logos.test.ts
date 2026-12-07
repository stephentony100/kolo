import { test } from "node:test";
import assert from "node:assert/strict";
import { STOCKS } from "@kolo/shared";
import { PARTNER_LOGOS, STOCK_LOGOS } from "../src/lib/logos.ts";

test("every supported stock has a logo", () => {
  for (const s of STOCKS) assert.match(STOCK_LOGOS[s.ticker]?.d ?? "", /^M/, s.ticker);
});

test("partner marks are present", () => {
  assert.match(PARTNER_LOGOS.coinbase, /^M/);
  assert.match(PARTNER_LOGOS.chainlink, /^M/);
});
