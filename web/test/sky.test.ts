import { test } from "node:test";
import assert from "node:assert/strict";
import { skyTier, type SkyEnv } from "../src/lib/sky.ts";

const capable: SkyEnv = { reducedMotion: false, saveData: false, deviceMemory: 8, cores: 8, webgl: true };

test("a capable device gets the live sky", () => {
  assert.equal(skyTier(capable), "live");
  // Safari and Firefox don't report deviceMemory: unknown is not low
  assert.equal(skyTier({ ...capable, deviceMemory: undefined }), "live");
});

test("reduced motion, Save-Data and no WebGL show the still", () => {
  assert.equal(skyTier({ ...capable, reducedMotion: true }), "still");
  assert.equal(skyTier({ ...capable, saveData: true }), "still");
  assert.equal(skyTier({ ...capable, webgl: false }), "still");
});

test("low memory or few cores show the still", () => {
  assert.equal(skyTier({ ...capable, deviceMemory: 2 }), "still");
  assert.equal(skyTier({ ...capable, cores: 2 }), "still");
  assert.equal(skyTier({ ...capable, deviceMemory: 4, cores: 4 }), "live");
});

test("?sky= overrides, but live still needs WebGL", () => {
  assert.equal(skyTier({ ...capable, override: "still" }), "still");
  assert.equal(skyTier({ ...capable, reducedMotion: true, override: "live" }), "live");
  assert.equal(skyTier({ ...capable, webgl: false, override: "live" }), "still");
});
