import { test } from "node:test";
import assert from "node:assert/strict";
import { parseThemePref, resolveTheme } from "../src/lib/theme.ts";

test("explicit preference wins over the system", () => {
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});

test("system follows the OS", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
});

test("unknown stored values fall back to system", () => {
  assert.equal(parseThemePref("dark"), "dark");
  assert.equal(parseThemePref("light"), "light");
  assert.equal(parseThemePref("purple"), "system");
  assert.equal(parseThemePref(undefined), "system");
  assert.equal(parseThemePref(null), "system");
});
