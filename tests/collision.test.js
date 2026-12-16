import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAR, VEHICLES, bodyRect, centerToRear, setVehicle, DEFAULT_VEHICLE_ID } from '../js/car.js';
import { rectsOverlap, shapesOverlap, pointInShape } from '../js/collision.js';
import { Game } from '../js/game.js';

const carRect = (x, y, angle = 0) => ({
  x, y, hw: CAR.length / 2, hh: CAR.width / 2, angle, shape: 'car',
});

function fakeGame(obstacles, start) {
  const scenario = {
    bounds: { x: 0, y: 0, w: 40, h: 40 },
    obstacles,
    scenery: [],
    start,
    targets: [{ x: 35, y: 35, w: 5, h: 2.6, angle: 0, headings: [0], tol: 10 }],
    bg: '#474b52',
  };
  const input = { clear() {}, left: false, right: false, up: false, down: false };
  const g = new Game({ getContext: () => ({}) }, input, {});
  g.load(scenario, {});
  return { g, input };
}

test('car octagon: transparent corner zone does not collide, side does', () => {
  setVehicle(DEFAULT_VEHICLE_ID);
  const a = carRect(0, 0);
  // Corner-to-corner diagonal: sharp rects overlap, chamfered octagons do not.
  const diag = carRect(CAR.length - 0.18, CAR.width - 0.13);
  assert.equal(rectsOverlap(a, diag), true, 'sharp rects would (wrongly) collide');
  assert.equal(shapesOverlap(a, diag), false, 'chamfered corners pass each other');
  // Side-by-side contact still collides.
  assert.equal(shapesOverlap(a, carRect(0, CAR.width - 0.01)), true);
  assert.equal(shapesOverlap(a, carRect(0, CAR.width + 0.01)), false);
  // Nose-to-tail contact still collides.
  assert.equal(shapesOverlap(a, carRect(CAR.length - 0.01, 0)), true);
  assert.equal(shapesOverlap(a, carRect(CAR.length + 0.01, 0)), false);
  // The rect corner point itself is outside the octagon.
  assert.equal(pointInShape(a.hw - 0.01, a.hh - 0.01, a), false);
  assert.equal(pointInShape(a.hw - 0.01, 0, a), true);
});

test('cone and tree trunk collide as circles, not squares', () => {
  setVehicle(DEFAULT_VEHICLE_ID);
  const a = carRect(0, 0);
  const cone = { x: a.hw + 0.20, y: a.hh + 0.20, hw: 0.25, hh: 0.25, angle: 0, shape: 'circle', circle: 0.22 };
  assert.equal(rectsOverlap(a, cone), true, 'square cone box would (wrongly) collide');
  assert.equal(shapesOverlap(a, cone), false, 'round cone clears the corner');
  const coneHit = { ...cone, x: a.hw + 0.10, y: 0 };
  assert.equal(shapesOverlap(a, coneHit), true, 'cone against the nose still hits');
});

test('sprite width calibration is measured per vehicle and sane', () => {
  for (const v of VEHICLES) {
    assert.ok(v.spriteBodyFrac >= 0.80 && v.spriteBodyFrac <= 0.95,
      `${v.id} spriteBodyFrac ${v.spriteBodyFrac} in range`);
  }
  // The cars whose sprites were narrowest in the image get the smallest frac
  // (drawn widest), correcting the old uniform 0.90.
  const byId = Object.fromEntries(VEHICLES.map((v) => [v.id, v.spriteBodyFrac]));
  assert.ok(byId.mini < 0.90 && byId.xc60 < 0.90 && byId.lexuslm < 0.90);
  assert.ok(byId.hatchback > byId.mini);
});

test('crash stops at the contact point, not a step short', () => {
  setVehicle(DEFAULT_VEHICLE_ID);
  // Wall left edge at x=9.75; nose starts 3 cm short of it at full speed
  // (one frame of travel is 8.3 cm, so the old code stopped 3 cm away).
  const wall = { type: 'wall', x: 10, y: 10, w: 0.5, h: 10, angle: 0 };
  const startX = 9.75 - 0.03 - CAR.length / 2;
  const { g, input } = fakeGame([wall], { x: startX, y: 10, angle: 0 });
  input.up = true;
  g.v = CAR.maxFwd;
  g.step(1 / 60);
  assert.equal(g.crashes, 1);
  const nose = bodyRect(g.pose).x + CAR.length / 2;
  const gap = 9.75 - nose;
  assert.ok(gap >= 0 && gap < 0.01, `stopped at contact, gap ${(gap * 1000).toFixed(1)} mm`);
  // Holding the pedal against the wall must not count more crashes.
  for (let i = 0; i < 30; i++) g.step(1 / 60);
  assert.equal(g.crashes, 1, 'no repeat crash while blocked');
  const nose2 = bodyRect(g.pose).x + CAR.length / 2;
  assert.ok(9.75 - nose2 >= 0, 'never creeps through the wall');
});

test('driving past a parked car corner with 10 cm clearance does not crash', () => {
  setVehicle(DEFAULT_VEHICLE_ID);
  // Parked car centre (12,10); player drives east with its side overlapping
  // the parked car's corner band by 25 cm in rect terms — only the chamfered
  // corners are near each other, with ~3 cm of real clearance at the tips.
  const parked = { type: 'car', x: 12, y: 10, w: CAR.length, h: CAR.width, angle: 0, color: '#888888' };
  const y = 10 + CAR.width - 0.25;
  const { g, input } = fakeGame([parked], { x: 7.0, y, angle: 0 });
  input.up = true;
  // Drive until the nose is 10 cm past the parked car's rear edge.
  const rearEdge = 12 - CAR.length / 2;
  for (let i = 0; i < 600 && bodyRect(g.pose).x + CAR.length / 2 < rearEdge + 0.10; i++) {
    g.v = Math.max(g.v, 1.5);
    g.step(1 / 60);
  }
  assert.ok(bodyRect(g.pose).x + CAR.length / 2 >= rearEdge + 0.10, 'nose passed the corner');
  assert.equal(g.crashes, 0, 'corner clearance is not a crash');
  // Keep going: the full-width side eventually reaches the parked corner.
  for (let i = 0; i < 600 && g.crashes === 0; i++) {
    g.v = Math.max(g.v, 1.5);
    g.step(1 / 60);
  }
  assert.equal(g.crashes, 1, 'real contact still crashes');
});

test('spawn pose from centerToRear carries the car shape', () => {
  const body = bodyRect(centerToRear({ x: 5, y: 5, angle: 0 }));
  assert.equal(body.shape, 'car');
});
