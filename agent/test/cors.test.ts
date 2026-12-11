import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedOrigin, parseOrigins } from "../src/cors.ts";

test("parseOrigins: comma-separated, trimmed, empties dropped, default when unset", () => {
  assert.deepEqual(parseOrigins("https://usekolo.xyz, https://kolo-lake.vercel.app ,"), ["https://usekolo.xyz", "https://kolo-lake.vercel.app"]);
  assert.deepEqual(parseOrigins(undefined), ["http://localhost:3000"]);
  assert.deepEqual(parseOrigins(""), ["http://localhost:3000"]);
});

test("allowedOrigin: echoes a listed origin, otherwise falls back to the first", () => {
  const list = ["https://usekolo.xyz", "https://kolo-lake.vercel.app"];
  assert.equal(allowedOrigin("https://kolo-lake.vercel.app", list), "https://kolo-lake.vercel.app");
  assert.equal(allowedOrigin("https://usekolo.xyz", list), "https://usekolo.xyz");
  assert.equal(allowedOrigin("https://evil.example", list), "https://usekolo.xyz");
  assert.equal(allowedOrigin(undefined, list), "https://usekolo.xyz");
});
