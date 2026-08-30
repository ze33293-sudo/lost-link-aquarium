import assert from "node:assert/strict";
import test from "node:test";

await import("../core.js");
await import("../aquarium-scene.js");

const { createFish, deriveVisualTraits, hashString, normalizeUrl } = globalThis.AquariumCore;
const { deriveAmbientWildlife } = globalThis.AquariumScene;

test("normalizeUrl trims input and adds https", () => {
  assert.equal(normalizeUrl("  example.com/path  "), "https://example.com/path");
  assert.equal(normalizeUrl("http://example.com/path"), "http://example.com/path");
  assert.equal(normalizeUrl(""), "");
});

test("hashString is stable and distinguishes inputs", () => {
  assert.equal(hashString("lost-link"), hashString("lost-link"));
  assert.notEqual(hashString("lost-link"), hashString("another-link"));
});

test("the same URL always creates the same fish", () => {
  assert.deepEqual(createFish("example.com/lost"), createFish("example.com/lost"));
});

test("different URLs create different fish identities", () => {
  assert.notEqual(createFish("example.com/a").id, createFish("example.com/b").id);
});

test("generated traits stay inside supported ranges", () => {
  const fish = createFish("https://internet.love/one-more-click");
  assert.ok(fish.size >= 0.72 && fish.size <= 1.19);
  assert.ok(fish.speed >= 0.42 && fish.speed <= 0.99);
  assert.ok(["普通", "稀有", "史诗", "传说"].includes(fish.rarity));
  assert.equal(fish.accessory, "halo");
});

test("the same visual seed always creates the same glass-fish traits", () => {
  assert.deepEqual(
    deriveVisualTraits("example.com/lost"),
    deriveVisualTraits("https://example.com/lost"),
  );
});

test("visual traits stay inside supported ranges", () => {
  const traits = deriveVisualTraits("https://museum.edu/archive/missing");
  assert.ok(Number.isInteger(traits.facetCount));
  assert.ok(traits.facetCount >= 5 && traits.facetCount <= 8);
  assert.ok(traits.finAmplitude >= 0.16 && traits.finAmplitude <= 0.37);
  assert.ok(traits.depth >= 0.32 && traits.depth <= 0.89);
  assert.ok(traits.iridescence >= 0.45 && traits.iridescence <= 0.9);
  assert.ok(traits.phase >= 0 && traits.phase <= 6.27);
  assert.ok(["cruise", "wander", "dive", "school"].includes(traits.swimProfile));
  assert.ok(traits.turnRate >= 0.18 && traits.turnRate <= 0.49);
  assert.ok(traits.verticalRange >= 0.14 && traits.verticalRange <= 0.45);
  assert.ok(traits.schoolAffinity >= 0.25 && traits.schoolAffinity <= 0.95);
});

test("ambient wildlife is deterministic and keeps a restrained species mix", () => {
  const desktop = deriveAmbientWildlife(2000, 900, false);
  const mobile = deriveAmbientWildlife(720, 520, true);
  assert.deepEqual(desktop, deriveAmbientWildlife(2000, 900, false));
  assert.equal(desktop.length, 13);
  assert.equal(mobile.length, 8);
  assert.deepEqual([...new Set(desktop.map((item) => item.kind))].sort(), ["crab", "jelly", "plankton", "ray", "school", "seahorse", "shrimp"]);
  desktop.forEach((item) => {
    assert.ok(item.size >= 0.7 && item.size <= 1.16);
    assert.ok(Number.isFinite(item.phase));
  });
});
