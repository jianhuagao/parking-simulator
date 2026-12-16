import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_LEVELS_KEY,
  CUSTOM_SCHEMA_VERSION,
  ITEM_DEFS,
  ITEM_TYPES,
  MAX_ITEMS,
  cloneLevel,
  clearDraft,
  deleteCustomLevel,
  downloadLevel,
  exportLevel,
  getCustomLevel,
  isSolidType,
  levelToScenario,
  loadCustomLevels,
  loadDraft,
  makeId,
  makeItem,
  newCustomLevel,
  parseImportedLevel,
  sanitizeLevel,
  saveCustomLevels,
  saveDraft,
  serializeExport,
  upsertCustomLevel,
  validateLevel,
} from '../js/custom.js';
import { SAMPLE_LEVELS, getSampleLevel } from '../js/samples.js';
import { drawGround } from '../js/render.js';
import { Game } from '../js/game.js';
import { centerToRear } from '../js/car.js';

const D2R = Math.PI / 180;

function fakeStorage() {
  const data = new Map();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

test('item definitions cover every type with the agreed defaults', () => {
  assert.deepEqual(ITEM_TYPES, ['car', 'wall', 'cone', 'barrier', 'tree', 'hedge', 'post', 'curb', 'island']);
  assert.deepEqual(
    { w: ITEM_DEFS.car.w, h: ITEM_DEFS.car.h, color: ITEM_DEFS.car.color, solid: ITEM_DEFS.car.solid },
    { w: 4.38, h: 1.83, color: '#1565c0', solid: true },
  );
  assert.deepEqual([ITEM_DEFS.wall.w, ITEM_DEFS.wall.h, ITEM_DEFS.wall.color], [4, 0.4, '#7a7d82']);
  assert.deepEqual([ITEM_DEFS.cone.w, ITEM_DEFS.cone.h], [0.5, 0.5]);
  assert.deepEqual([ITEM_DEFS.barrier.w, ITEM_DEFS.barrier.h], [2, 0.35]);
  assert.deepEqual([ITEM_DEFS.tree.w, ITEM_DEFS.tree.h], [2.2, 2.2]);
  assert.deepEqual([ITEM_DEFS.hedge.w, ITEM_DEFS.hedge.h], [3, 1]);
  assert.deepEqual([ITEM_DEFS.post.w, ITEM_DEFS.post.h], [0.35, 0.35]);
  assert.deepEqual([ITEM_DEFS.curb.w, ITEM_DEFS.curb.h], [4, 0.25]);
  assert.deepEqual([ITEM_DEFS.island.w, ITEM_DEFS.island.h], [4, 2]);
  for (const type of ITEM_TYPES) {
    assert.equal(typeof ITEM_DEFS[type].label, 'string');
    assert.equal(isSolidType(type), type !== 'curb' && type !== 'island', type);
  }
  assert.equal(CUSTOM_SCHEMA_VERSION, 1);
  assert.equal(MAX_ITEMS, 300);
  assert.equal(CUSTOM_LEVELS_KEY, 'parksim.v1.customLevels');
});

test('makeId is unique and url-safe', () => {
  const ids = new Set(Array.from({ length: 200 }, () => makeId()));
  assert.equal(ids.size, 200);
  for (const id of ids) assert.match(id, /^[a-z0-9][a-z0-9-]{2,63}$/);
  assert.match(makeId('item'), /^item-/);
});

test('makeItem applies defaults and overrides', () => {
  const cone = makeItem('cone', 3, 4);
  assert.equal(cone.type, 'cone');
  assert.deepEqual([cone.x, cone.y, cone.w, cone.h, cone.angle], [3, 4, 0.5, 0.5, 0]);
  assert.equal(cone.color, ITEM_DEFS.cone.color);
  assert.ok(cone.id);

  const car = makeItem('car', 1, 2, { angle: 270, color: '#ff0000', w: 5 });
  assert.equal(car.angle, -90); // normalised
  assert.equal(car.color, '#ff0000');
  assert.equal(car.w, 5);
  assert.equal(car.h, 1.83);
  assert.notEqual(makeItem('cone', 0, 0).id, cone.id);
  assert.throws(() => makeItem('rocket', 0, 0), /Unknown item type/);
});

test('default level is playable and validates cleanly', () => {
  const level = newCustomLevel();
  assert.equal(level.schemaVersion, 1);
  assert.equal(level.name, 'My custom level');
  assert.equal(level.par, 1);
  assert.deepEqual(level.map, { w: 34, h: 22, bg: '#474b52' });
  assert.equal(level.start.angle, 0);
  assert.ok(level.start.x < level.map.w / 2, 'start on the left');
  assert.deepEqual([level.target.w, level.target.h], [5, 2.6]);
  assert.equal(level.target.angle, level.target.heading);
  const count = (type) => level.items.filter((i) => i.type === type).length;
  assert.ok(count('car') >= 2 && count('cone') >= 3 && count('barrier') >= 1);
  assert.ok(count('tree') >= 1 && count('wall') >= 1);
  assert.deepEqual(validateLevel(level), { errors: [], warnings: [] });
  assert.equal(sanitizeLevel(level).ok, true);
});

test('levelToScenario converts degrees, trees and drivable items', () => {
  const level = newCustomLevel();
  level.items.push(makeItem('curb', 20, 20), makeItem('island', 26, 18));
  const s = levelToScenario(level);
  assert.equal(s.id, level.id);
  assert.equal(s.title, level.name);
  assert.equal(s.difficulty, 'Custom');
  assert.equal(s.group, 'custom');
  assert.equal(s.par, level.par);
  assert.equal(s.custom, true);
  assert.equal(s.customId, level.id);
  assert.deepEqual(s.bounds, { x: 0, y: 0, w: 34, h: 22 });
  assert.equal(s.bg, '#474b52');
  assert.equal(s.start.angle, 0);
  assert.equal(s.targets.length, 1);
  assert.equal(s.targets[0].angle, -90 * D2R);
  assert.deepEqual(s.targets[0].headings, [-90 * D2R]);
  assert.equal(s.targets[0].tol, 10);
  assert.equal(s.targets[0].requireStop, true);

  const obstacleTypes = s.obstacles.map((o) => o.type);
  for (const type of ['car', 'cone', 'barrier', 'wall', 'curb', 'island']) {
    assert.ok(obstacleTypes.includes(type), `${type} should be an obstacle`);
  }
  assert.ok(!obstacleTypes.includes('tree'), 'trees are scenery, not obstacles');
  const parkedCar = s.obstacles.find((o) => o.type === 'car');
  assert.equal(parkedCar.angle, -90 * D2R);

  const ground = s.scenery.find((o) => o.type === 'rect');
  assert.deepEqual(ground, { type: 'rect', x: 17, y: 11, w: 34, h: 22, angle: 0, fill: '#474b52' });
  const tree = s.scenery.find((o) => o.type === 'tree');
  assert.equal(tree.r, 1.1);
  assert.equal(tree.layer, 'top');
});

test('cloneLevel deep-copies with a new id and name suffix', () => {
  const level = newCustomLevel();
  const copy = cloneLevel(level);
  assert.notEqual(copy.id, level.id);
  assert.equal(copy.name, 'My custom level copy');
  copy.items[0].x = 999;
  copy.map.w = 12;
  assert.notEqual(level.items[0].x, 999);
  assert.equal(level.map.w, 34);
  const same = cloneLevel(level, { newId: false, nameSuffix: '' });
  assert.equal(same.id, level.id);
  assert.equal(same.name, level.name);
});

test('export then import round-trips the level', () => {
  const level = newCustomLevel();
  const wrapped = exportLevel(level);
  assert.equal(wrapped.format, 'parking-trainer-custom-level');
  assert.equal(wrapped.schemaVersion, 1);
  assert.ok(!Number.isNaN(Date.parse(wrapped.exportedAt)));
  wrapped.level.name = 'mutated';
  assert.equal(level.name, 'My custom level', 'export is a deep copy');

  const text = serializeExport(level);
  assert.ok(text.includes('\n  "format"'), 'two-space indent');
  const parsed = parseImportedLevel(text);
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  assert.deepEqual(parsed.level, level);
});

test('bare level import works and sanitize cleans values', () => {
  const level = newCustomLevel();
  const raw = JSON.parse(JSON.stringify(level));
  raw.name = '  Trimmed name  ';
  raw.id = 'NOT VALID!';
  raw.start.angle = 450;
  raw.target.heading = -270;
  raw.items[0].x = 26.50004;
  delete raw.items[0].id;
  delete raw.items[0].color;
  delete raw.createdAt;
  delete raw.updatedAt;
  const parsed = parseImportedLevel(JSON.stringify(raw));
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  assert.equal(parsed.level.name, 'Trimmed name');
  assert.match(parsed.level.id, /^custom-/);
  assert.equal(parsed.level.start.angle, 90);
  assert.equal(parsed.level.target.heading, 90);
  assert.equal(parsed.level.items[0].x, 26.5);
  assert.ok(parsed.level.items[0].id);
  assert.equal(parsed.level.items[0].color, ITEM_DEFS.car.color);
  assert.ok(!Number.isNaN(Date.parse(parsed.level.createdAt)));
  assert.ok(!Number.isNaN(Date.parse(parsed.level.updatedAt)));
});

test('import rejects bad JSON, wrapper, types, colours, sizes and overflow', () => {
  const base = () => JSON.parse(JSON.stringify(newCustomLevel()));
  const cases = [
    ['not json at all', /Invalid JSON/],
    ['x'.repeat(1024 * 1024 + 1), /too large/],
    [JSON.stringify({ format: 'something-else', schemaVersion: 1, level: base() }), /format/i],
    [JSON.stringify({ format: 'parking-trainer-custom-level', schemaVersion: 2, level: base() }), /schema version/i],
  ];
  const unknown = base();
  unknown.items.push({ id: 'item-x', type: 'rocket', x: 1, y: 1, w: 1, h: 1, angle: 0 });
  cases.push([JSON.stringify(unknown), /unknown type/i]);

  const tooMany = base();
  tooMany.items = Array.from({ length: MAX_ITEMS + 1 }, (_, i) => ({
    id: `item-${i}`, type: 'cone', x: 1, y: 1, w: 0.5, h: 0.5, angle: 0,
  }));
  cases.push([JSON.stringify(tooMany), /too many items/i]);

  const badColor = base();
  badColor.items[0].color = 'red';
  cases.push([JSON.stringify(badColor), /colour/i]);

  const badBg = base();
  badBg.map.bg = '#12345';
  cases.push([JSON.stringify(badBg), /background/i]);

  const smallMap = base();
  smallMap.map.w = 8;
  cases.push([JSON.stringify(smallMap), /Map width/]);

  const noVersion = base();
  delete noVersion.schemaVersion;
  cases.push([JSON.stringify(noVersion), /schema version/i]);

  const emptyName = base();
  emptyName.name = '   ';
  cases.push([JSON.stringify(emptyName), /name/i]);

  const badPar = base();
  badPar.par = 1.5;
  cases.push([JSON.stringify(badPar), /Par/]);

  for (const [text, pattern] of cases) {
    const result = parseImportedLevel(text);
    assert.equal(result.ok, false, pattern);
    assert.equal(result.level, null);
    assert.ok(result.errors.length > 0);
    assert.match(result.errors.join(' '), pattern);
  }
  assert.equal(sanitizeLevel(null).ok, false);
  assert.equal(sanitizeLevel([1, 2]).ok, false);
});

test('validateLevel catches unplayable layouts', () => {
  const onCone = newCustomLevel();
  onCone.items.push(makeItem('cone', onCone.start.x, onCone.start.y));
  assert.match(validateLevel(onCone).errors.join(' '), /starting position overlaps a traffic cone/i);

  // Bay rule: narrower than the car is an error, shorter than the car is not
  // (the nose may stick out) — it only earns a warning.
  const narrowTarget = newCustomLevel();
  narrowTarget.target = { ...narrowTarget.target, w: 5, h: 1.7 };
  assert.match(validateLevel(narrowTarget).errors.join(' '), /too narrow/i);

  const shortTarget = newCustomLevel();
  shortTarget.target = { ...shortTarget.target, w: 3, h: 2.6 };
  assert.deepEqual(validateLevel(shortTarget).errors, []);
  assert.match(validateLevel(shortTarget).warnings.join(' '), /shorter than your car/i);

  const walledTarget = newCustomLevel();
  walledTarget.items.push(makeItem('wall', walledTarget.target.x, walledTarget.target.y));
  assert.match(validateLevel(walledTarget).errors.join(' '), /target space overlaps a wall/i);

  const startOut = newCustomLevel();
  startOut.start = { x: 1, y: 11, angle: 0 };
  assert.match(validateLevel(startOut).errors.join(' '), /starting position extends outside/i);

  const targetOut = newCustomLevel();
  targetOut.target = { ...targetOut.target, x: 33.5 };
  assert.match(validateLevel(targetOut).errors.join(' '), /target space extends outside/i);

  const badPar = newCustomLevel();
  badPar.par = 99;
  assert.match(validateLevel(badPar).errors.join(' '), /Par/);

  // A tree canopy may overhang the target; only the 0.6 m trunk is solid.
  const canopy = newCustomLevel();
  canopy.items = [makeItem('tree', canopy.target.x + 1.7, canopy.target.y)];
  assert.deepEqual(validateLevel(canopy).errors, []);
  const trunk = newCustomLevel();
  trunk.items = [makeItem('tree', trunk.target.x, trunk.target.y)];
  assert.match(validateLevel(trunk).errors.join(' '), /target space overlaps a tree/i);
});

test('validateLevel warns about drivable overlap, outside items and empty levels', () => {
  const onCurb = newCustomLevel();
  onCurb.items.push(makeItem('curb', onCurb.start.x, onCurb.start.y));
  const curbResult = validateLevel(onCurb);
  assert.deepEqual(curbResult.errors, []);
  assert.match(curbResult.warnings.join(' '), /starting position is on a curb/i);

  const outside = newCustomLevel();
  outside.items.push(makeItem('cone', -2, 5));
  assert.match(validateLevel(outside).warnings.join(' '), /centred outside the map/i);

  const empty = newCustomLevel();
  empty.items = [];
  const emptyResult = validateLevel(empty);
  assert.deepEqual(emptyResult.errors, []);
  assert.match(emptyResult.warnings.join(' '), /no items/i);
});

test('storage round-trip with a fake storage', () => {
  const storage = fakeStorage();
  assert.deepEqual(loadCustomLevels(storage), []);

  const level = newCustomLevel();
  const saved = upsertCustomLevel(level, storage);
  assert.equal(saved.id, level.id);
  assert.deepEqual(loadCustomLevels(storage).map((l) => l.id), [level.id]);
  assert.equal(getCustomLevel(level.id, storage).name, level.name);
  assert.equal(getCustomLevel('custom-missing', storage), null);

  // Upserting the same id replaces rather than duplicates, and bumps updatedAt.
  const edited = { ...saved, name: 'Renamed', updatedAt: '2000-01-01T00:00:00.000Z' };
  const resaved = upsertCustomLevel(edited, storage);
  assert.equal(resaved.name, 'Renamed');
  assert.notEqual(resaved.updatedAt, '2000-01-01T00:00:00.000Z');
  assert.equal(loadCustomLevels(storage).length, 1);

  const second = upsertCustomLevel(newCustomLevel({ name: 'Second' }), storage);
  assert.equal(loadCustomLevels(storage).length, 2);
  assert.equal(deleteCustomLevel(second.id, storage), true);
  assert.equal(deleteCustomLevel(second.id, storage), false);
  assert.deepEqual(loadCustomLevels(storage).map((l) => l.id), [level.id]);

  assert.equal(saveCustomLevels([], storage), true);
  assert.deepEqual(loadCustomLevels(storage), []);
  assert.equal(saveCustomLevels('nope', storage), false);
  assert.equal(upsertCustomLevel({ name: '' }, storage), null);
});

test('storage tolerates corrupt data and missing storage', () => {
  const storage = fakeStorage();
  storage.setItem(CUSTOM_LEVELS_KEY, '{broken json');
  assert.deepEqual(loadCustomLevels(storage), []);
  storage.setItem(CUSTOM_LEVELS_KEY, JSON.stringify({ not: 'an array' }));
  assert.deepEqual(loadCustomLevels(storage), []);

  const good = newCustomLevel();
  storage.setItem(CUSTOM_LEVELS_KEY, JSON.stringify([good, { bogus: true }, null]));
  assert.deepEqual(loadCustomLevels(storage).map((l) => l.id), [good.id]);

  assert.deepEqual(loadCustomLevels(null), []);
  assert.equal(saveCustomLevels([], null), false);
  assert.equal(getCustomLevel(good.id, null), null);
  assert.equal(deleteCustomLevel(good.id, null), false);
});

test('draft save, load and clear', () => {
  const storage = fakeStorage();
  const level = newCustomLevel();
  assert.equal(loadDraft(level.id, storage), null);
  assert.equal(saveDraft(level, storage), true);
  assert.ok(storage.data.has(`parksim.v1.customDraft.${level.id}`));

  const draft = loadDraft(level.id, storage);
  assert.ok(!Number.isNaN(Date.parse(draft.savedAt)));
  assert.deepEqual(draft.level, level);

  // A half-finished draft (empty name) still round-trips for the editor.
  const wip = { ...level, name: '' };
  saveDraft(wip, storage);
  assert.equal(loadDraft(level.id, storage).level.name, '');

  storage.setItem(`parksim.v1.customDraft.${level.id}`, 'not json');
  assert.equal(loadDraft(level.id, storage), null);

  saveDraft(level, storage);
  assert.equal(clearDraft(level.id, storage), true);
  assert.equal(loadDraft(level.id, storage), null);
  assert.equal(saveDraft(level, null), false);
});

test('downloadLevel is a no-op outside a browser', () => {
  assert.equal(downloadLevel(newCustomLevel()), false);
});

test('built-in sample levels are valid, unique and playable', () => {
  assert.equal(SAMPLE_LEVELS.length, 2);
  const ids = SAMPLE_LEVELS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length, 'sample ids are unique');
  for (const level of SAMPLE_LEVELS) {
    assert.match(level.id, /^sample-/, level.id);
    assert.equal(getSampleLevel(level.id), level);
    assert.deepEqual(validateLevel(level), { errors: [], warnings: [] }, level.id);
    assert.equal(sanitizeLevel(level).ok, true, level.id);
    const itemIds = level.items.map((i) => i.id);
    assert.equal(new Set(itemIds).size, itemIds.length, `${level.id} item ids unique`);
    const scenario = levelToScenario(level);
    assert.equal(scenario.id, level.id);
    assert.equal(scenario.custom, true);
    assert.equal(scenario.title, level.name);
    assert.deepEqual(scenario.bounds, { x: 0, y: 0, w: level.map.w, h: level.map.h });
    assert.equal(scenario.targets.length, 1);
  }
  assert.equal(getSampleLevel('sample-nope'), null);
  assert.equal(getSampleLevel('custom-nope'), null);
});

test('drawGround paints the perimeter wall only for custom levels', () => {
  const fakeCtx = () => {
    const calls = [];
    return {
      calls,
      fillStyle: '', strokeStyle: '', lineWidth: 1,
      fillRect: (...a) => calls.push(['fillRect', ...a]),
      strokeRect: (...a) => calls.push(['strokeRect', ...a]),
    };
  };
  const bounds = { x: 0, y: 0, w: 34, h: 22 };

  // Built-in scenario: exactly the old behaviour, one background fill.
  const plain = fakeCtx();
  drawGround(plain, { bounds, bg: '#474b52' });
  assert.deepEqual(plain.calls, [['fillRect', -200, -200, 434, 422]]);

  // Custom level: same background, then the wall ring outside the bounds.
  const custom = fakeCtx();
  drawGround(custom, { bounds, bg: '#474b52', custom: true });
  assert.deepEqual(custom.calls[0], ['fillRect', -200, -200, 434, 422]);
  assert.ok(custom.calls.length > 20, 'wall base, rails and posts are drawn');
  // Nothing of the wall intrudes into the drivable area: every wall rect is
  // either a ring stroke around the bounds or a fill touching the outside.
  for (const [kind, x, y, w, h] of custom.calls.slice(1)) {
    if (kind === 'fillRect') {
      const inside = x >= 0 && y >= 0 && x + w <= bounds.w && y + h <= bounds.h;
      assert.equal(inside, false, `wall fill inside map: ${[x, y, w, h]}`);
    } else {
      // Ring strokes surround the bounds; post outlines sit outside them.
      const inside = x >= 0 && y >= 0 && x + w <= bounds.w && y + h <= bounds.h;
      assert.equal(inside, false, `wall stroke inside map: ${[x, y, w, h]}`);
    }
  }
});

test('parking sensors see the perimeter wall in custom levels only', () => {
  // Same bound walls Game.load builds for a 34x22 map.
  const b = { x: 0, y: 0, w: 34, h: 22 }, t = 2;
  const walls = [
    { type: 'bound', x: b.x + b.w / 2, y: b.y - t / 2, hw: (b.w + 2 * t) / 2, hh: t / 2, angle: 0 },
    { type: 'bound', x: b.x + b.w / 2, y: b.y + b.h + t / 2, hw: (b.w + 2 * t) / 2, hh: t / 2, angle: 0 },
    { type: 'bound', x: b.x - t / 2, y: b.y + b.h / 2, hw: t / 2, hh: (b.h + 2 * t) / 2, angle: 0 },
    { type: 'bound', x: b.x + b.w + t / 2, y: b.y + b.h / 2, hw: t / 2, hh: (b.h + 2 * t) / 2, angle: 0 },
  ];
  // Car centre 3.2 m from the west wall, nose pointing at it: front bumper
  // is about 1 m from the wall, inside the 1.5 m sensor range.
  const pose = centerToRear({ x: 3.2, y: 11, angle: Math.PI });
  const sensorsFor = (custom) => Game.prototype.computeSensors.call({
    scenario: { custom }, obstacles: walls, pose,
  });
  const custom = sensorsFor(true);
  assert.ok(Math.min(...custom.front) < 1.5, `custom front sensors see wall: ${custom.front}`);
  const builtin = sensorsFor(false);
  assert.ok(Math.min(...builtin.front) >= 1.5, 'built-in sensor behaviour unchanged');
});
