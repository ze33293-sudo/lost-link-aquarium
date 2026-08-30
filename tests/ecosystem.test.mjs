import assert from "node:assert/strict";
import test from "node:test";

await import("../core.js");
await import("../ecosystem.js");

const { create, deriveConfig } = globalThis.AquariumEcosystem;

function advance(simulation, seconds, step = 1 / 60) {
  const count = Math.ceil(seconds / step);
  for (let index = 0; index < count; index += 1) simulation.step(step);
}

test("flow-field quality budgets follow desktop and mobile targets", () => {
  const desktop = deriveConfig(2000, 900, false, false);
  const mobile = deriveConfig(720, 520, true, false);
  assert.equal(desktop.columns, 32);
  assert.equal(desktop.rows, 18);
  assert.equal(desktop.maxFood, 18);
  assert.equal(desktop.maxRipples, 4);
  assert.equal(mobile.columns, 20);
  assert.equal(mobile.rows, 12);
  assert.equal(mobile.maxFood, 10);
  assert.equal(mobile.maxRipples, 2);
});

test("fixed-step flow is deterministic and reacts to a wake", () => {
  const first = create({ width: 1200, height: 700, seed: "flow-test" });
  const second = create({ width: 1200, height: 700, seed: "flow-test" });
  advance(first, 1);
  advance(second, 1);
  assert.deepEqual(first.sampleFlow(420, 260), second.sampleFlow(420, 260));

  const baseline = first.sampleFlow(420, 260);
  first.injectWake(420, 260, 680, -220, 170);
  const disturbed = first.sampleFlow(420, 260);
  assert.ok(Math.hypot(disturbed.x - baseline.x, disturbed.y - baseline.y) > 10);
});

test("ripples are bounded and expire", () => {
  const simulation = create({ width: 900, height: 600, mobile: true });
  for (let index = 0; index < 6; index += 1) simulation.pulseAt(450, 300);
  assert.equal(simulation.getRipples().length, 2);
  assert.ok(simulation.rippleForce(460, 300).strength >= 0);
  advance(simulation, 2.2);
  assert.equal(simulation.getRipples().length, 0);
});

test("food drifts inside bounds, can be eaten, and otherwise expires", () => {
  const events = [];
  const simulation = create({ width: 800, height: 500, mobile: false, onEvent: (event) => events.push(event) });
  simulation.feedAt(400, 40, 7);
  simulation.feedAt(400, 40, 20);
  assert.equal(simulation.getFood().length, 14);
  advance(simulation, 1);
  simulation.getFood().forEach((item) => {
    assert.ok(item.x >= 6 && item.x <= 794);
    assert.ok(item.y >= 6 && item.y <= 486);
  });
  const nearest = simulation.nearestFood(400, 80, 500);
  assert.ok(nearest);
  assert.equal(simulation.consumeFood(nearest.id, "test-fish"), true);
  assert.ok(events.some((event) => event.type === "food-eaten"));
  advance(simulation, 12);
  assert.equal(simulation.getFood().length, 0);
});

test("plant rigs accept direct manipulation and spring back after release", () => {
  const simulation = create({ width: 1000, height: 700 });
  simulation.setPlants([{ id: "kelp-test", kind: "kelp", x: 500, y: 660, height: 210 }]);
  simulation.dragPlant("kelp-test", 120, 34);
  advance(simulation, 0.5);
  const dragged = simulation.getPlantPose("kelp-test");
  assert.equal(dragged.dragging, true);
  assert.ok(dragged.bendX > 40);
  simulation.releasePlant("kelp-test");
  advance(simulation, 4);
  const released = simulation.getPlantPose("kelp-test");
  assert.equal(released.dragging, false);
  assert.ok(Math.abs(released.bendX) < Math.abs(dragged.bendX));
});

test("reduced-motion keeps a stable twilight and weaker pulses", () => {
  const simulation = create({ width: 900, height: 600, reducedMotion: true });
  const ripple = simulation.pulseAt(450, 300, 1);
  assert.equal(simulation.getTwilight(), 0.46);
  assert.ok(ripple.strength <= 0.34);
  advance(simulation, 3);
  assert.equal(simulation.getTwilight(), 0.46);
});
