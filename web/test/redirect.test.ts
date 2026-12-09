import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../src/lib/redirect.ts";

test("same-site paths pass through", () => {
  for (const p of ["/", "/deposit", "/c/12", "/c/12?created=1", "/g/3#top"]) assert.equal(safeNextPath(p), p);
});

test("anything that could leave the site falls back", () => {
  for (const p of [null, undefined, "", "//evil.com", "/\\evil.com", "\\\\evil.com", "/\\/evil.com", "https://evil.com", "evil.com", "javascript:alert(1)", "/\t/evil.com", "/\n/evil.com", " /deposit"])
    assert.equal(safeNextPath(p), "/", JSON.stringify(p));
  assert.equal(safeNextPath("//evil.com", "/deposit"), "/deposit");
});
