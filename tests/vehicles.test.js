import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR, VEHICLES, DEFAULT_VEHICLE_ID, getVehicle, setVehicle, currentVehicle,
  frontOverhang, bodyRect, centerToRear, advance,
} from '../js/car.js';
import { targetInside, BAY_TAIL_TOLERANCE } from '../js/game.js';
import { levelToScenario, newCustomLevel, validateLevel } from '../js/custom.js';
import { SCENARIOS } from '../js/scenarios.js';

// Published dimensions (length × width / wheelbase, mm) of the reference cars,
// as confirmed with the user. Width is the body without mirrors.
const EXPECTED = {
  hatchback: [4380, 1830, 2700, 35],
  mini: [3876, 1744, 2495, 38],
  sylphy: [4652, 1815, 2712, 35],
  s60: [4778, 1850, 2872, 35],
  bmw530li: [5175, 1900, 3105, 34],
  maybach: [5469, 1921, 3396, 33],
  xc60: [4708, 1902, 2865, 35],
  bmwx5: [5060, 2004, 3105, 34],
  gls: [5210, 2030, 3135, 32.5],
  lexuslm: [5125, 1890, 3000, 33],
};

test('vehicle table: 10 vehicles with the confirmed dimensions', () => {
  assert.equal(VEHICLES.length, 10);
  assert.equal(new Set(VEHICLES.map((v) => v.id)).size, 10, 'ids unique');
  for (const v of VEHICLES) {
    const [l, w, wb, steer] = EXPECTED[v.id];
    assert.equal(Math.round(v.length * 1000), l, `${v.id} length`);
    assert.equal(Math.round(v.width * 1000), w, `${v.id} width`);
    assert.equal(Math.round(v.wheelbase * 1000), wb, `${v.id} wheelbase`);
    assert.equal(v.maxSteerDeg, steer, `${v.id} max steer`);
    assert.ok(['hatch', 'sedan', 'suv', 'mpv'].includes(v.bodyType), `${v.id} body type`);
    assert.ok(v.label && v.ref, `${v.id} names`);
  }
});

test('vehicle geometry is physically plausible for every vehicle', () => {
  for (const v of VEHICLES) {
    const front = frontOverhang(v);
    assert.ok(v.rearOverhang > 0.5 && v.rearOverhang < 1.35, `${v.id} rear overhang ${v.rearOverhang}`);
    assert.ok(front > 0.6 && front < 1.25, `${v.id} front overhang ${front}`);
    assert.ok(Math.abs(v.track - (v.width - 0.27)) < 0.06, `${v.id} track ≈ width − 0.27`);
    assert.ok(v.track < v.width, `${v.id} track inside body`);
    assert.ok(v.tireLen > 0.55 && v.tireLen < 0.8, `${v.id} tyre length`);
    assert.ok(v.tireWid > 0.19 && v.tireWid < 0.3, `${v.id} tyre width`);
    // Turning radius of the rear axle at full lock grows with size class.
    const R = v.wheelbase / Math.tan(v.maxSteerDeg * Math.PI / 180);
    assert.ok(R > 3.0 && R < 5.6, `${v.id} turning radius ${R.toFixed(2)}`);
  }
  const radius = (id) => {
    const v = getVehicle(id);
    return v.wheelbase / Math.tan(v.maxSteerDeg * Math.PI / 180);
  };
  assert.ok(radius('mini') < radius('hatchback'), 'MINI turns tighter than default');
  assert.ok(radius('maybach') > radius('bmw530li'), 'Maybach turns wider than 530Li');
  assert.ok(radius('gls') > radius('xc60'), 'GLS turns wider than XC60');
});

test('default vehicle is exactly the original car', () => {
  setVehicle(DEFAULT_VEHICLE_ID);
  assert.equal(CAR.length, 4.38);
  assert.equal(CAR.width, 1.83);
  assert.equal(CAR.wheelbase, 2.70);
  assert.equal(CAR.track, 1.56);
  assert.equal(CAR.rearOverhang, 0.78);
  assert.equal(CAR.maxSteer, 35 * Math.PI / 180);
  assert.equal(CAR.centerOffset, 4.38 / 2 - 0.78);
  assert.equal(currentVehicle().id, DEFAULT_VEHICLE_ID);
});

test('switching vehicle changes body, kinematics and steering lock', () => {
  try {
    setVehicle('maybach');
    assert.equal(CAR.length, 5.469);
    assert.ok(Math.abs(CAR.maxSteer - 33 * Math.PI / 180) < 1e-12);
    const body = bodyRect(centerToRear({ x: 10, y: 10, angle: 0 }));
    assert.equal(body.hw, 5.469 / 2);
    assert.equal(body.hh, 1.921 / 2);
    assert.ok(Math.abs(body.x - 10) < 1e-9 && Math.abs(body.y - 10) < 1e-9);
    // Full-lock arc: rear axle follows R = wheelbase / tan(maxSteer).
    const R = CAR.wheelbase / Math.tan(CAR.maxSteer);
    let p = { x: 0, y: 0, theta: 0 };
    for (let i = 0; i < 1000; i++) p = advance(p, (Math.PI * R) / 1000, CAR.maxSteer);
    assert.ok(Math.abs(p.x) < 1e-6 && Math.abs(p.y - 2 * R) < 1e-6, 'half circle at Maybach radius');
    setVehicle('mini');
    assert.equal(CAR.length, 3.876);
    assert.ok(Math.abs(CAR.maxSteer - 38 * Math.PI / 180) < 1e-12);
    setVehicle('no-such-vehicle');
    assert.equal(CAR.id, DEFAULT_VEHICLE_ID, 'unknown id falls back to default');
  } finally {
    setVehicle(DEFAULT_VEHICLE_ID);
  }
});

// A 5.0 × 2.6 m bay centred at (10, 10), deep end to the north (back line
// y = 7.5), aisle to the south — the perpendicular-reverse layout.
const baySpec = {
  x: 10, y: 10, w: 2.6, h: 5, angle: 0,
  headings: [Math.PI / 2], tol: 7, parkDeep: -Math.PI / 2,
};
const bayRect = { x: 10, y: 10, hw: 1.3, hh: 2.5, angle: 0 };
const bodyAt = (x, y, angle = Math.PI / 2) => bodyRect(centerToRear({ x, y, angle }));

test('bay rule: long car with tail at the back line parks, nose sticking out', () => {
  setVehicle('maybach'); // 5.469 m long in a 5.0 m bay
  try {
    // Tail 0.3 m from the back line (y=7.5): centre y = 7.5 + 0.3 + L/2.
    const y = 7.5 + 0.3 + CAR.length / 2;
    assert.equal(targetInside(bodyAt(10, y), Math.PI / 2, baySpec, bayRect), true);
    // Tail exactly at the tolerance edge still counts.
    const yEdge = 7.5 + BAY_TAIL_TOLERANCE + CAR.length / 2;
    assert.equal(targetInside(bodyAt(10, yEdge), Math.PI / 2, baySpec, bayRect), true);
  } finally {
    setVehicle(DEFAULT_VEHICLE_ID);
  }
});

test('bay rule: side over the line, tail too far, or tail past the back line fails', () => {
  setVehicle('maybach');
  try {
    const y = 7.5 + 0.3 + CAR.length / 2;
    // Shifted sideways so a flank crosses the bay line (bay half-width 1.3,
    // car half-width 0.96: 0.4 m off centre puts the side at 1.36 > 1.3).
    assert.equal(targetInside(bodyAt(10.4, y), Math.PI / 2, baySpec, bayRect), false, 'side over line');
    // Tail 1.0 m short of the back line.
    assert.equal(targetInside(bodyAt(10, y + 0.7), Math.PI / 2, baySpec, bayRect), false, 'tail too far');
    // Tail 0.2 m past the back line.
    assert.equal(targetInside(bodyAt(10, y - 0.5), Math.PI / 2, baySpec, bayRect), false, 'tail past line');
    // Slight angle within heading tolerance but a corner crosses the side line.
    assert.equal(targetInside(bodyAt(10, y, Math.PI / 2 + 0.15), Math.PI / 2 + 0.15, baySpec, bayRect), false, 'angled corner over line');
  } finally {
    setVehicle(DEFAULT_VEHICLE_ID);
  }
});

test('bay rule: nose-in keeps the old fully-inside rule and also allows sticking out', () => {
  // Bottom-row bay, deep end south, car noses in heading south.
  const spec = { ...baySpec, parkDeep: Math.PI / 2 };
  setVehicle(DEFAULT_VEHICLE_ID);
  // In a longer bay, fully inside but nose 1.0 m from the back line:
  // counted before, still counts.
  const longSpec = { ...spec, h: 6 };
  const longRect = { ...bayRect, hh: 3 };
  assert.equal(targetInside(bodyAt(10, 9.8), Math.PI / 2, longSpec, longRect), true);
  setVehicle('gls'); // 5.21 m in a 5.0 m bay, nose near the back line, tail out
  try {
    const y = 12.5 - 0.3 - CAR.length / 2; // nose 0.3 m from back line y=12.5
    assert.equal(targetInside(bodyAt(10, y), Math.PI / 2, spec, bayRect), true);
  } finally {
    setVehicle(DEFAULT_VEHICLE_ID);
  }
});

test('plain targets still need the whole car inside', () => {
  const spec = { x: 10, y: 10, w: 5.4, h: 2.3, angle: 0, headings: [0], tol: 6 };
  const rect = { x: 10, y: 10, hw: 2.7, hh: 1.15, angle: 0 };
  setVehicle('maybach'); // longer than the gap
  try {
    assert.equal(targetInside(bodyAt(10, 10, 0), 0, spec, rect), false);
  } finally {
    setVehicle(DEFAULT_VEHICLE_ID);
  }
  assert.equal(targetInside(bodyAt(10, 10, 0), 0, spec, rect), true);
});

test('built-in targets: bays marked parkDeep, parallel/turn/exit unmarked', () => {
  const byId = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));
  for (const id of ['diagonal-45', 'diagonal-60-reverse', 'perpendicular-forward', 'perpendicular-reverse']) {
    assert.equal(typeof byId[id].targets[0].parkDeep, 'number', `${id} is a bay`);
  }
  for (const id of ['parallel-forward', 'parallel-easy', 'parallel-tight',
    'turn-around-empty', 'two-point-turn', 'multi-point-turn']) {
    assert.equal(byId[id].targets[0].parkDeep, undefined, `${id} keeps full-inside rule`);
  }
  for (const id of ['parking-lot-easy', 'parking-lot-hard']) {
    const [spots, exit] = byId[id].stages;
    assert.ok(spots.every((t) => typeof t.parkDeep === 'number'), `${id} spots are bays`);
    assert.equal(exit[0].parkDeep, undefined, `${id} exit keeps full-inside rule`);
  }
});

test('custom level target is a bay with the tail as the deep end', () => {
  const level = newCustomLevel();
  const sc = levelToScenario(level);
  const heading = level.target.heading * Math.PI / 180;
  assert.ok(Math.cos(sc.targets[0].parkDeep - (heading + Math.PI)) > 1 - 1e-9);
});

test('editor validation follows the selected vehicle width', () => {
  const level = newCustomLevel();
  level.target = { ...level.target, w: 5, h: 1.95 }; // fits default (1.83), not GLS (2.03)
  setVehicle(DEFAULT_VEHICLE_ID);
  assert.deepEqual(validateLevel(level).errors, []);
  setVehicle('gls');
  try {
    assert.match(validateLevel(level).errors.join(' '), /too narrow/i);
  } finally {
    setVehicle(DEFAULT_VEHICLE_ID);
  }
});

test('progress is recorded per vehicle and legacy records belong to the default', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  try {
    const storage = await import('../js/storage.js');
    // Legacy flat record from before vehicles existed.
    store.set('parksim.v1.progress', JSON.stringify({
      'parallel-easy': { reversals: 2, crashes: 0 },
    }));
    assert.deepEqual(storage.loadProgress('hatchback')['parallel-easy'], { reversals: 2, crashes: 0 });
    assert.equal(storage.loadProgress('maybach')['parallel-easy'], undefined);
    // Recording for another vehicle does not touch the default record.
    storage.recordResult('parallel-easy', { reversals: 5, crashes: 1 }, 'maybach');
    assert.deepEqual(storage.loadProgress('hatchback')['parallel-easy'], { reversals: 2, crashes: 0 });
    assert.deepEqual(storage.loadProgress('maybach')['parallel-easy'], { reversals: 5, crashes: 1 });
    // A worse run does not replace the best; a better one does.
    assert.equal(storage.recordResult('parallel-easy', { reversals: 9, crashes: 3 }, 'maybach').isNewBest, false);
    assert.equal(storage.recordResult('parallel-easy', { reversals: 3, crashes: 0 }, 'maybach').isNewBest, true);
    assert.deepEqual(storage.loadProgress('maybach')['parallel-easy'], { reversals: 3, crashes: 0 });
    // Vehicle selection persistence.
    storage.saveVehicleId('gls');
    assert.equal(storage.loadVehicleId(), 'gls');
  } finally {
    delete globalThis.localStorage;
  }
});

test('long vehicle spawns inside the map in a custom level', async () => {
  const { Game } = await import('../js/game.js');
  const { SAMPLE_LEVELS } = await import('../js/samples.js');
  const { rectsOverlap } = await import('../js/collision.js');
  setVehicle('maybach'); // sample 1 start was authored for a shorter car
  try {
    const sc = levelToScenario(SAMPLE_LEVELS[0]);
    const g = new Game({ getContext: () => ({}) }, { clear() {} }, {});
    g.load(sc, {});
    const body = bodyRect(g.pose);
    assert.equal(g.obstacles.some((o) => rectsOverlap(body, o)), false, 'no spawn overlap');
    assert.ok(body.x - body.hw >= sc.bounds.x, 'tail inside the map');
  } finally {
    setVehicle(DEFAULT_VEHICLE_ID);
  }
});

test('sensor rays follow the vehicle size', async () => {
  const { Game } = await import('../js/game.js');
  const { centerToRear: c2r } = await import('../js/car.js');
  // West bound wall of a 34x22 custom map; car nose 1.0 m from it.
  const walls = [{ type: 'bound', x: -1, y: 11, hw: 1, hh: 13, angle: 0 }];
  for (const id of ['mini', 'maybach']) {
    setVehicle(id);
    const pose = c2r({ x: CAR.length / 2 + 1.0, y: 11, angle: Math.PI });
    const sensors = Game.prototype.computeSensors.call({
      scenario: { custom: true }, obstacles: walls, pose,
    });
    assert.ok(Math.min(...sensors.front) < 1.5, `${id} front sensors see the wall`);
    assert.ok(Math.min(...sensors.front) > 0.5, `${id} distance is about 1 m, not scaled wrong`);
  }
  setVehicle(DEFAULT_VEHICLE_ID);
});

test('every vehicle has its own complete top-view styling', () => {
  const combos = new Set();
  for (const v of VEHICLES) {
    const st = v.style;
    assert.ok(st, `${v.id} has style`);
    for (const key of ['cabR', 'cabF', 'roofR', 'roofF', 'rearCorner', 'nose', 'frontW', 'rearW', 'noseTip']) {
      assert.equal(typeof st[key], 'number', `${v.id} style.${key}`);
    }
    assert.ok(st.cabR < st.roofR && st.roofR < st.roofF && st.roofF < st.cabF, `${v.id} glasshouse order`);
    assert.ok(['none', 'small', 'pano', 'dual'].includes(st.sunroof), `${v.id} sunroof`);
    assert.ok(st.head && st.tail && st.grille, `${v.id} lamps/grille`);
    combos.add(`${st.head}/${st.tail}/${st.grille}/${st.sunroof}`);
  }
  // No two cars share the full lamp+grille+sunroof signature except the two
  // Volvos, which differ in tail lamp (C-shape vs axe blade).
  assert.ok(combos.size >= 9, `distinct styling signatures: ${combos.size}`);
  assert.notEqual(getVehicle('s60').style.tail, getVehicle('xc60').style.tail);
  assert.equal(getVehicle('mini').style.head, 'round');
  assert.equal(getVehicle('lexuslm').style.sunroof, 'dual');
  assert.equal(getVehicle('maybach').style.tail, 'fullbar');
});

test('every vehicle has a photorealistic sprite asset', async () => {
  const { existsSync, statSync, readFileSync } = await import('node:fs');
  const { carSpriteUrl, nearestVehicleId } = await import('../js/render.js');
  for (const v of VEHICLES) {
    const url = carSpriteUrl(v.id);
    assert.equal(url, `assets/cars/${v.id}.webp`);
    const path = new URL(`../${url}`, import.meta.url);
    assert.ok(existsSync(path), `${v.id} sprite exists`);
    const size = statSync(path).size;
    assert.ok(size > 20_000 && size < 250_000, `${v.id} sprite size sane: ${size}`);
    const head = readFileSync(path).subarray(0, 12).toString('latin1');
    assert.ok(head.startsWith('RIFF') && head.slice(8) === 'WEBP', `${v.id} is WebP`);
  }
  // Parked cars pick the nearest model by size.
  assert.equal(nearestVehicleId(3.9, 1.75), 'mini');
  assert.equal(nearestVehicleId(5.45, 1.92), 'maybach');
  assert.equal(nearestVehicleId(4.4, 1.83), 'hatchback');
});
