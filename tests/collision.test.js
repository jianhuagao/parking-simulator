import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR, VEHICLES, bodyRect, centerToRear, polygonRadius, setVehicle,
  silhouettePoints, DEFAULT_VEHICLE_ID,
} from '../js/car.js';
import { rayShape, rectsOverlap, shapesOverlap, pointInShape } from '../js/collision.js';
import { SILHOUETTES } from '../js/silhouettes.js';
import { setCarSpriteReadyForTest } from '../js/render.js';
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

test('silhouettes: every vehicle traced, 40-90 points, extents match the sprite', () => {
  for (const v of VEHICLES) {
    const raw = SILHOUETTES[v.id];
    assert.ok(raw, `${v.id} has a silhouette`);
    assert.ok(raw.length >= 40 && raw.length <= 90, `${v.id} ${raw.length} points`);
    const pts = silhouettePoints(v.id, v.length, v.width);
    const nose = Math.max(...pts.map((p) => p[0]));
    const tail = Math.min(...pts.map((p) => p[0]));
    const mirror = Math.max(...pts.map((p) => Math.abs(p[1])));
    // Nose/tail tips sit within a few cm of the drawn image ends (some
    // sprites have a small transparent inset, which must be honoured).
    assert.ok(nose <= v.length / 2 + 0.01 && nose > v.length / 2 - 0.05, `${v.id} nose ${nose}`);
    assert.ok(tail >= -v.length / 2 - 0.01 && tail < -v.length / 2 + 0.08, `${v.id} tail ${tail}`);
    // Mirrors stick out past the body width, as drawn.
    assert.ok(mirror > v.width / 2 + 0.05, `${v.id} mirror half-width ${mirror}`);
  }
  // The 530Li nose taper that the octagon got wrong: 10 cm behind the tip
  // the drawn half-width is ~0.54 m, not the octagon's 0.75 m.
  const pts = silhouettePoints('bmw530li', 5.175, 1.9);
  const x = 5.175 / 2 - 0.10;
  let half = 0;
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) {
      half = Math.max(half, Math.abs(a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1])));
    }
  }
  assert.ok(half > 0.45 && half < 0.62, `530Li half-width near nose ${half.toFixed(2)} m`);
});

test('silhouette precision: 5 cm at the nose corner and 3 cm at the side do not collide', () => {
  setVehicle('bmw530li');
  const body = bodyRect(centerToRear({ x: 0, y: 0, angle: 0 }), true);
  assert.equal(body.shape, 'poly');
  const pts = body.points;
  const noseX = Math.max(...pts.map((p) => p[0]));
  // Wall 5 cm ahead of the nose tip: clear. 1 cm into the tip: hit.
  const wallAt = (edgeX) => ({ x: edgeX + 0.25, y: 0, hw: 0.25, hh: 3, angle: 0 });
  assert.equal(shapesOverlap(body, wallAt(noseX + 0.05)), false, '5 cm nose gap');
  assert.equal(shapesOverlap(body, wallAt(noseX - 0.01)), true, 'nose contact');
  // Small cone beside the tapered nose corner (the old invisible zone):
  // at 10 cm behind the tip the body half-width is ~0.54 m, so a 5 cm
  // radius cone centred at y=0.64 (edge at 0.59) has ~5 cm clearance and
  // must not hit, even though it is well inside the old octagon/rect.
  const coneAt = (y) => ({
    x: CAR.length / 2 - 0.10, y, hw: 0.05, hh: 0.05, angle: 0,
    shape: 'circle', circle: 0.05,
  });
  assert.equal(shapesOverlap(body, coneAt(0.64)), false, 'nose-corner clearance');
  assert.equal(shapesOverlap(body, coneAt(0.59)), true, 'nose-corner contact');
  // Side: rear-half wall (clear of the mirror) 3 cm off the widest body
  // point behind the mirror does not hit; 1 cm into it does.
  const rearHalf = Math.max(...pts.filter((p) => p[0] < 0).map((p) => Math.abs(p[1])));
  const sideWall = (edgeY) => ({ x: -1.2, y: edgeY + 0.25, hw: 1.2, hh: 0.25, angle: 0 });
  assert.equal(shapesOverlap(body, sideWall(rearHalf + 0.03)), false, '3 cm side gap');
  assert.equal(shapesOverlap(body, sideWall(rearHalf - 0.01)), true, 'side contact');
  // Mirror: a block at mirror height hits the mirror even though it is
  // outside the body width; 3 cm beyond the mirror tip clears.
  const mirror = pts.reduce((a, p) => (Math.abs(p[1]) > Math.abs(a[1]) ? p : a));
  const mirrorBlock = (innerY) => ({
    x: mirror[0], y: innerY + 0.1, hw: 0.1, hh: 0.1, angle: 0,
  });
  assert.equal(shapesOverlap(body, mirrorBlock(Math.abs(mirror[1]) - 0.02)), true, 'mirror contact');
  assert.equal(shapesOverlap(body, mirrorBlock(Math.abs(mirror[1]) + 0.03)), false, 'mirror clearance');
  // Sensor ray sees the same outline: nose tip distance, and a ray through
  // the transparent nose corner misses.
  const parked = {
    x: 6, y: 0, hw: CAR.length / 2, hh: CAR.width / 2, angle: Math.PI,
    shape: 'poly', points: pts, radius: polygonRadius(pts), type: 'car',
  };
  const d = rayShape(0, 0, 1, 0, parked, 10);
  assert.ok(Math.abs(d - (6 - noseX)) < 0.02, `ray to nose tip ${d.toFixed(3)}`);
  assert.equal(rayShape(0, 0.85, 1, 0, parked, 10) > 6 - noseX + 0.2, true,
    'ray beside the tapered nose travels further');
});

test('game: mirrors pass with 5 cm clearance, clip at 5 cm overlap', () => {
  setVehicle('bmw530li');
  setCarSpriteReadyForTest('bmw530li', true);
  try {
    const pts = silhouettePoints('bmw530li', CAR.length, CAR.width);
    const mirrorHalf = Math.max(...pts.map((p) => Math.abs(p[1])));
    const parked = {
      type: 'car', x: 16, y: 10, w: CAR.length, h: CAR.width, angle: 0, color: '#888888',
    };
    const drive = (dy) => {
      const { g, input } = fakeGame([parked], { x: 8, y: 10 + dy, angle: 0 });
      input.up = true;
      for (let i = 0; i < 900 && bodyRect(g.pose).x < 19 && g.crashes === 0; i++) {
        g.v = Math.max(g.v, 1.5);
        g.step(1 / 60);
      }
      return g;
    };
    // Mirror tips 5 cm apart: bodies are ~29 cm apart, only mirrors near.
    const clear = drive(mirrorHalf * 2 + 0.05);
    assert.equal(clear.crashes, 0, 'mirrors clear by 5 cm');
    assert.ok(bodyRect(clear.pose).x >= 19, 'drove past the parked car');
    // Mirror tips overlapping by 5 cm: must crash when they align.
    const clip = drive(mirrorHalf * 2 - 0.05);
    assert.equal(clip.crashes, 1, 'mirror clip crashes');
  } finally {
    setCarSpriteReadyForTest('bmw530li', false);
    setVehicle(DEFAULT_VEHICLE_ID);
  }
});
