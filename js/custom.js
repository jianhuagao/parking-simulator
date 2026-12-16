// Custom level model: schema, validation, import/export, storage, and
// conversion to a playable scenario. Pure logic, no DOM except downloadLevel.
//
// Level shape (all angles in degrees, coordinates in metres, centre-based):
//   {
//     schemaVersion: 1,
//     id: 'custom-xxxx', name, description, par,
//     map: { w, h, bg },                       // bg is '#rrggbb'
//     start: { x, y, angle },
//     target: { x, y, w, h, angle, heading },  // w runs along angle
//     items: [{ id, type, x, y, w, h, angle, color }],
//     createdAt, updatedAt,                    // ISO strings
//   }

import { CAR } from './car.js';
import { corners, pointInRect, rectsOverlap } from './collision.js';

export const CUSTOM_SCHEMA_VERSION = 1;
export const CUSTOM_LEVEL_FORMAT = 'parking-trainer-custom-level';
export const MAX_ITEMS = 300;
export const CUSTOM_LEVELS_KEY = 'parksim.v1.customLevels';
export const CUSTOM_DRAFT_KEY_PREFIX = 'parksim.v1.customDraft.';

export const ITEM_TYPES = ['car', 'wall', 'cone', 'barrier', 'tree', 'hedge', 'post', 'curb', 'island'];

// Default size (metres), colour and solidity per item type. For a tree, w/h is
// the canopy diameter; only its 0.6 m trunk collides (handled by game.js).
export const ITEM_DEFS = {
  car:     { label: 'Parked car',   w: 4.38, h: 1.83, color: '#1565c0', solid: true },
  wall:    { label: 'Wall',         w: 4,    h: 0.4,  color: '#7a7d82', solid: true },
  cone:    { label: 'Traffic cone', w: 0.5,  h: 0.5,  color: '#e65100', solid: true },
  barrier: { label: 'Barrier',      w: 2,    h: 0.35, color: '#f9a825', solid: true },
  tree:    { label: 'Tree',         w: 2.2,  h: 2.2,  color: '#2e7d32', solid: true },
  hedge:   { label: 'Hedge',        w: 3,    h: 1,    color: '#2f5d27', solid: true },
  post:    { label: 'Post',         w: 0.35, h: 0.35, color: '#ffca28', solid: true },
  curb:    { label: 'Curb',         w: 4,    h: 0.25, color: '#cfcac0', solid: false },
  island:  { label: 'Island',       w: 4,    h: 2,    color: '#5f8a43', solid: false },
};

export const SOLID_TYPES = new Set(ITEM_TYPES.filter((t) => ITEM_DEFS[t].solid));

export function isSolidType(type) {
  return SOLID_TYPES.has(type);
}

const MAP_W_MIN = 12, MAP_W_MAX = 80;
const MAP_H_MIN = 10, MAP_H_MAX = 60;
const TARGET_MIN = 1, TARGET_MAX = 15;
const ITEM_MIN = 0.1, ITEM_MAX = 40;
const TRUNK = 0.6; // tree trunk collision size, mirrors game.js
const MAX_IMPORT_LENGTH = 1024 * 1024; // 1 MB of text
const ID_RE = /^[a-z0-9][a-z0-9-]{2,63}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const D2R = Math.PI / 180;
const EPS = 1e-9;

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const round3 = (v) => Math.round(v * 1000) / 1000 + 0; // +0 turns -0 into 0

/** Normalise an angle in degrees to (-180, 180]. */
function normalizeAngleDeg(a) {
  let r = ((a + 180) % 360 + 360) % 360 - 180;
  if (r === -180) r = 180;
  return round3(r);
}

function deepClone(value) {
  if (value === undefined) return undefined;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function nowISO() {
  return new Date().toISOString();
}

/** Unique id like 'custom-…', lowercase letters/digits/hyphens only. */
let idCounter = 0;
export function makeId(prefix = 'custom') {
  const clean = String(prefix ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'custom';
  let suffix;
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      suffix = globalThis.crypto.randomUUID().toLowerCase();
    }
  } catch { /* fall through to the manual suffix */ }
  if (!suffix) {
    idCounter = (idCounter + 1) % 0xffffff;
    const rand = Math.floor(Math.random() * 0xffffffff).toString(36);
    suffix = `${Date.now().toString(36)}-${idCounter.toString(36)}-${rand}`;
  }
  return `${clean}-${suffix}`.slice(0, 64).replace(/-+$/, '');
}

/** Build an item of `type` at (x, y) with ITEM_DEFS defaults plus overrides. */
export function makeItem(type, x, y, overrides = {}) {
  const def = ITEM_DEFS[type];
  if (!def) throw new Error(`Unknown item type: ${type}`);
  const o = isObject(overrides) ? overrides : {};
  const item = {
    id: typeof o.id === 'string' && ID_RE.test(o.id) ? o.id : makeId('item'),
    type,
    x: isFiniteNumber(o.x) ? o.x : x,
    y: isFiniteNumber(o.y) ? o.y : y,
    w: isFiniteNumber(o.w) ? o.w : def.w,
    h: isFiniteNumber(o.h) ? o.h : def.h,
    angle: isFiniteNumber(o.angle) ? normalizeAngleDeg(o.angle) : 0,
    color: o.color !== undefined ? o.color : def.color,
  };
  if (isFiniteNumber(item.x)) item.x = round3(item.x);
  if (isFiniteNumber(item.y)) item.y = round3(item.y);
  item.w = round3(item.w);
  item.h = round3(item.h);
  return item;
}

/** A playable default level: start on the left, bay top-right between two cars. */
export function newCustomLevel(overrides = {}) {
  const now = nowISO();
  const level = {
    schemaVersion: CUSTOM_SCHEMA_VERSION,
    id: makeId('custom'),
    name: 'My custom level',
    description: 'Park in the marked space.',
    par: 1,
    map: { w: 34, h: 22, bg: '#474b52' },
    start: { x: 4, y: 11, angle: 0 },
    target: { x: 29, y: 4.5, w: 5, h: 2.6, angle: -90, heading: -90 },
    items: [
      makeItem('car', 26.5, 4.5, { angle: -90 }),
      makeItem('car', 31.7, 4.5, { angle: -90, color: '#c62828' }),
      makeItem('cone', 12, 6),
      makeItem('cone', 14, 6),
      makeItem('cone', 16, 6),
      makeItem('barrier', 18, 16),
      makeItem('tree', 8, 4),
      makeItem('wall', 10, 18),
    ],
    createdAt: now,
    updatedAt: now,
  };
  if (isObject(overrides)) {
    const { map, start, target, ...rest } = overrides;
    Object.assign(level, deepClone(rest));
    if (isObject(map)) Object.assign(level.map, deepClone(map));
    if (isObject(start)) Object.assign(level.start, deepClone(start));
    if (isObject(target)) Object.assign(level.target, deepClone(target));
  }
  return level;
}

/** Deep copy; by default gives the copy a fresh id and a ' copy' name suffix. */
export function cloneLevel(level, { newId = true, nameSuffix = ' copy' } = {}) {
  if (!isObject(level)) throw new TypeError('cloneLevel expects a level object.');
  const copy = deepClone(level);
  if (newId) copy.id = makeId('custom');
  if (nameSuffix && typeof copy.name === 'string' && copy.name) {
    copy.name = (copy.name + nameSuffix).slice(0, 80);
  }
  return copy;
}

function cleanTimestamp(value, fallback) {
  if (typeof value === 'string') {
    const t = Date.parse(value);
    if (Number.isFinite(t)) return new Date(t).toISOString();
  }
  return fallback;
}

/**
 * Strictly validate and clean a raw level. Returns { ok, level, errors };
 * level is null when ok is false. Unknown fields are stripped, strings are
 * trimmed, numbers rounded to 3 decimals, angles normalised to (-180, 180].
 */
export function sanitizeLevel(raw) {
  const errors = [];
  if (!isObject(raw)) {
    return { ok: false, level: null, errors: ['Level must be an object.'] };
  }

  if (raw.schemaVersion !== CUSTOM_SCHEMA_VERSION) {
    errors.push(`Unsupported schema version: ${JSON.stringify(raw.schemaVersion ?? null)}. Expected ${CUSTOM_SCHEMA_VERSION}.`);
  }

  let name = '';
  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    errors.push('Level name must be a non-empty string.');
  } else if (raw.name.trim().length > 80) {
    errors.push('Level name must be at most 80 characters.');
  } else {
    name = raw.name.trim();
  }

  let description = '';
  if (raw.description !== undefined && raw.description !== null) {
    if (typeof raw.description !== 'string') {
      errors.push('Level description must be a string.');
    } else if (raw.description.trim().length > 300) {
      errors.push('Level description must be at most 300 characters.');
    } else {
      description = raw.description.trim();
    }
  }

  let par = 0;
  if (!Number.isInteger(raw.par) || raw.par < 0 || raw.par > 20) {
    errors.push('Par must be an integer between 0 and 20.');
  } else {
    par = raw.par;
  }

  const map = { w: 0, h: 0, bg: '#474b52' };
  if (!isObject(raw.map)) {
    errors.push('Level map must be an object with w, h and bg.');
  } else {
    if (!isFiniteNumber(raw.map.w) || raw.map.w < MAP_W_MIN || raw.map.w > MAP_W_MAX) {
      errors.push(`Map width must be a number between ${MAP_W_MIN} and ${MAP_W_MAX}.`);
    } else {
      map.w = round3(raw.map.w);
    }
    if (!isFiniteNumber(raw.map.h) || raw.map.h < MAP_H_MIN || raw.map.h > MAP_H_MAX) {
      errors.push(`Map height must be a number between ${MAP_H_MIN} and ${MAP_H_MAX}.`);
    } else {
      map.h = round3(raw.map.h);
    }
    if (typeof raw.map.bg !== 'string' || !COLOR_RE.test(raw.map.bg)) {
      errors.push('Map background must be a #rrggbb colour.');
    } else {
      map.bg = raw.map.bg.toLowerCase();
    }
  }

  const start = { x: 0, y: 0, angle: 0 };
  if (!isObject(raw.start)) {
    errors.push('Level start must be an object with x, y and angle.');
  } else {
    for (const key of ['x', 'y']) {
      if (!isFiniteNumber(raw.start[key])) errors.push(`Start ${key} must be a finite number.`);
      else start[key] = round3(raw.start[key]);
    }
    if (!isFiniteNumber(raw.start.angle)) errors.push('Start angle must be a finite number.');
    else start.angle = normalizeAngleDeg(raw.start.angle);
  }

  const target = { x: 0, y: 0, w: 0, h: 0, angle: 0, heading: 0 };
  if (!isObject(raw.target)) {
    errors.push('Level target must be an object with x, y, w, h, angle and heading.');
  } else {
    for (const key of ['x', 'y']) {
      if (!isFiniteNumber(raw.target[key])) errors.push(`Target ${key} must be a finite number.`);
      else target[key] = round3(raw.target[key]);
    }
    for (const key of ['w', 'h']) {
      if (!isFiniteNumber(raw.target[key]) || raw.target[key] < TARGET_MIN || raw.target[key] > TARGET_MAX) {
        errors.push(`Target ${key} must be a number between ${TARGET_MIN} and ${TARGET_MAX}.`);
      } else {
        target[key] = round3(raw.target[key]);
      }
    }
    for (const key of ['angle', 'heading']) {
      if (!isFiniteNumber(raw.target[key])) errors.push(`Target ${key} must be a finite number.`);
      else target[key] = normalizeAngleDeg(raw.target[key]);
    }
  }

  const items = [];
  if (!Array.isArray(raw.items)) {
    errors.push('Level items must be an array.');
  } else if (raw.items.length > MAX_ITEMS) {
    errors.push(`Level has too many items: ${raw.items.length} (maximum ${MAX_ITEMS}).`);
  } else {
    const seenIds = new Set();
    raw.items.forEach((rawItem, i) => {
      const label = `Item ${i + 1}`;
      if (!isObject(rawItem)) {
        errors.push(`${label} must be an object.`);
        return;
      }
      const def = ITEM_DEFS[rawItem.type];
      if (!def) {
        errors.push(`${label} has unknown type ${JSON.stringify(rawItem.type ?? null)}.`);
        return;
      }
      let valid = true;
      const item = { id: '', type: rawItem.type, x: 0, y: 0, w: 0, h: 0, angle: 0, color: def.color };
      for (const key of ['x', 'y']) {
        if (!isFiniteNumber(rawItem[key])) {
          errors.push(`${label} (${rawItem.type}) ${key} must be a finite number.`);
          valid = false;
        } else {
          item[key] = round3(rawItem[key]);
        }
      }
      for (const key of ['w', 'h']) {
        if (!isFiniteNumber(rawItem[key]) || rawItem[key] < ITEM_MIN || rawItem[key] > ITEM_MAX) {
          errors.push(`${label} (${rawItem.type}) ${key} must be a number between ${ITEM_MIN} and ${ITEM_MAX}.`);
          valid = false;
        } else {
          item[key] = round3(rawItem[key]);
        }
      }
      if (!isFiniteNumber(rawItem.angle)) {
        errors.push(`${label} (${rawItem.type}) angle must be a finite number.`);
        valid = false;
      } else {
        item.angle = normalizeAngleDeg(rawItem.angle);
      }
      if (rawItem.color !== undefined && rawItem.color !== null) {
        if (typeof rawItem.color !== 'string' || !COLOR_RE.test(rawItem.color)) {
          errors.push(`${label} (${rawItem.type}) colour must be a #rrggbb colour.`);
          valid = false;
        } else {
          item.color = rawItem.color.toLowerCase();
        }
      }
      if (!valid) return;
      item.id = typeof rawItem.id === 'string' && ID_RE.test(rawItem.id) && !seenIds.has(rawItem.id)
        ? rawItem.id
        : makeId('item');
      seenIds.add(item.id);
      items.push(item);
    });
  }

  if (errors.length) return { ok: false, level: null, errors };

  const now = nowISO();
  const level = {
    schemaVersion: CUSTOM_SCHEMA_VERSION,
    id: typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : makeId('custom'),
    name,
    description,
    par,
    map,
    start,
    target,
    items,
    createdAt: cleanTimestamp(raw.createdAt, now),
    updatedAt: cleanTimestamp(raw.updatedAt, now),
  };
  return { ok: true, level, errors: [] };
}

/** Wrap a level for export (deep copy, so later edits cannot leak into it). */
export function exportLevel(level) {
  return {
    format: CUSTOM_LEVEL_FORMAT,
    schemaVersion: CUSTOM_SCHEMA_VERSION,
    exportedAt: nowISO(),
    level: deepClone(level),
  };
}

export function serializeExport(level) {
  return JSON.stringify(exportLevel(level), null, 2);
}

/**
 * Parse imported text: either an export wrapper or a bare level.
 * Returns { ok, level, errors } like sanitizeLevel.
 */
export function parseImportedLevel(text) {
  if (typeof text !== 'string') {
    return { ok: false, level: null, errors: ['Imported level must be JSON text.'] };
  }
  if (text.length > MAX_IMPORT_LENGTH) {
    return { ok: false, level: null, errors: ['Imported file is too large (maximum 1 MB).'] };
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return { ok: false, level: null, errors: [`Invalid JSON: ${err.message}`] };
  }

  // Export wrapper: has a `level` payload (and usually a `format` marker).
  if (isObject(parsed) && ('level' in parsed || 'format' in parsed)) {
    const errors = [];
    if (parsed.format !== undefined && parsed.format !== CUSTOM_LEVEL_FORMAT) {
      errors.push(`Unknown file format: ${JSON.stringify(parsed.format)}. Expected "${CUSTOM_LEVEL_FORMAT}".`);
    }
    if (parsed.schemaVersion !== CUSTOM_SCHEMA_VERSION) {
      errors.push(`Unsupported schema version: ${JSON.stringify(parsed.schemaVersion ?? null)}. Expected ${CUSTOM_SCHEMA_VERSION}.`);
    }
    if (!isObject(parsed.level)) {
      errors.push('Exported file does not contain a level object.');
      return { ok: false, level: null, errors };
    }
    const result = sanitizeLevel(parsed.level);
    const all = [...errors, ...result.errors];
    return all.length ? { ok: false, level: null, errors: all } : result;
  }

  return sanitizeLevel(parsed);
}

// ---------------------------------------------------------------- validation

function toRect(x, y, w, h, angleDeg) {
  return { x, y, hw: w / 2, hh: h / 2, angle: (angleDeg || 0) * D2R };
}

function itemRect(item) {
  // Trees collide as a 0.6 m trunk, not as their full canopy.
  if (item.type === 'tree') return toRect(item.x, item.y, TRUNK, TRUNK, item.angle);
  return toRect(item.x, item.y, item.w, item.h, item.angle);
}

function cornersInsideMap(rect, map) {
  return corners(rect).every(([x, y]) => x >= -EPS && x <= map.w + EPS && y >= -EPS && y <= map.h + EPS);
}

const itemName = (item) => (ITEM_DEFS[item.type]?.label || item.type).toLowerCase();

/**
 * Playability checks for a (sanitized) level. Returns { errors, warnings }
 * with readable English messages; errors block playing, warnings do not.
 */
export function validateLevel(level) {
  const errors = [];
  const warnings = [];
  if (!isObject(level)) {
    return { errors: ['Level is missing or invalid.'], warnings };
  }

  const map = isObject(level.map) ? level.map : {};
  const mapOk = isFiniteNumber(map.w) && isFiniteNumber(map.h);
  if (!isFiniteNumber(map.w) || map.w < MAP_W_MIN || map.w > MAP_W_MAX) {
    errors.push(`Map width must be between ${MAP_W_MIN} and ${MAP_W_MAX} metres.`);
  }
  if (!isFiniteNumber(map.h) || map.h < MAP_H_MIN || map.h > MAP_H_MAX) {
    errors.push(`Map height must be between ${MAP_H_MIN} and ${MAP_H_MAX} metres.`);
  }

  if (!Number.isInteger(level.par) || level.par < 0 || level.par > 20) {
    errors.push('Par must be an integer between 0 and 20.');
  }

  const items = Array.isArray(level.items) ? level.items : null;
  if (!items) {
    errors.push('Level items must be an array.');
  } else if (items.length > MAX_ITEMS) {
    errors.push(`Level has too many items: ${items.length} (maximum ${MAX_ITEMS}).`);
  }
  const usableItems = (items || []).filter((item) => {
    if (!isObject(item) || !ITEM_DEFS[item.type]) {
      errors.push(`Unknown item type: ${JSON.stringify(item?.type ?? null)}.`);
      return false;
    }
    if (![item.x, item.y, item.w, item.h, item.angle].every(isFiniteNumber)) {
      errors.push(`A ${itemName(item)} has invalid position, size or angle.`);
      return false;
    }
    return true;
  });
  const solidItems = usableItems.filter((item) => isSolidType(item.type));
  const drivableItems = usableItems.filter((item) => !isSolidType(item.type));

  // Start pose: whole car body must be on the map and clear of solid items.
  const start = isObject(level.start) ? level.start : {};
  let startRect = null;
  if (![start.x, start.y, start.angle].every(isFiniteNumber)) {
    errors.push('Start position and angle must be finite numbers.');
  } else {
    startRect = toRect(start.x, start.y, CAR.length, CAR.width, start.angle);
    if (mapOk && !cornersInsideMap(startRect, map)) {
      errors.push('The starting position extends outside the map.');
    }
    for (const item of solidItems) {
      if (rectsOverlap(startRect, itemRect(item))) {
        errors.push(`The starting position overlaps a ${itemName(item)}.`);
      }
    }
  }

  // Target: on the map, big enough for the car at the required heading, and
  // clear of solid items.
  const target = isObject(level.target) ? level.target : {};
  let targetRect = null;
  if (![target.x, target.y, target.w, target.h, target.angle, target.heading].every(isFiniteNumber)
      || target.w <= 0 || target.h <= 0) {
    errors.push('Target position, size, angle and heading must be finite numbers.');
  } else {
    targetRect = toRect(target.x, target.y, target.w, target.h, target.angle);
    if (mapOk && !cornersInsideMap(targetRect, map)) {
      errors.push('The target space extends outside the map.');
    }
    // Bay rule: the tail must reach the back line and both sides stay inside
    // the lines, but the nose may stick out of the front line — so a bay
    // shorter than the car is fine, only a bay narrower than the car is not.
    const hr = target.heading * D2R;
    const ux = Math.cos(hr), uy = Math.sin(hr); // heading (nose) direction
    const along = corners(targetRect).map(([x, y]) => (x - target.x) * ux + (y - target.y) * uy);
    const across = corners(targetRect).map(([x, y]) => -(x - target.x) * uy + (y - target.y) * ux);
    const depth = Math.max(...along) - Math.min(...along);
    const bayWidth = Math.max(...across) - Math.min(...across);
    if (bayWidth < CAR.width - EPS) {
      errors.push('The target space is too narrow for the car at the required heading.');
    } else if (depth < 1.0) {
      errors.push('The target space is too small for the car at the required heading.');
    } else if (depth < CAR.length) {
      warnings.push('The target space is shorter than your car — the nose will stick out of the bay.');
    }
    for (const item of solidItems) {
      if (rectsOverlap(targetRect, itemRect(item))) {
        errors.push(`The target space overlaps a ${itemName(item)}.`);
      }
    }
  }

  if (items && items.length === 0) {
    warnings.push('This level has no items yet.');
  }
  if (mapOk) {
    for (const item of usableItems) {
      if (item.x < 0 || item.x > map.w || item.y < 0 || item.y > map.h) {
        warnings.push(`A ${itemName(item)} is centred outside the map.`);
      }
    }
  }
  for (const item of drivableItems) {
    const rect = toRect(item.x, item.y, item.w, item.h, item.angle);
    if (startRect && rectsOverlap(startRect, rect)) {
      warnings.push(`The starting position is on a ${itemName(item)}.`);
    }
    if (targetRect && rectsOverlap(targetRect, rect)) {
      warnings.push(`The target space is on a ${itemName(item)}.`);
    }
  }

  return { errors, warnings };
}

/** Convert a custom level (degrees) into a game scenario (radians). */
export function levelToScenario(level) {
  const { map, start, target } = level;
  const items = Array.isArray(level.items) ? level.items : [];
  const obstacles = [];
  const scenery = [{
    type: 'rect',
    x: map.w / 2,
    y: map.h / 2,
    w: map.w,
    h: map.h,
    angle: 0,
    fill: map.bg,
  }];
  for (const item of items) {
    if (item.type === 'tree') {
      scenery.push({ type: 'tree', x: item.x, y: item.y, r: item.w / 2, layer: 'top' });
    } else {
      obstacles.push({
        type: item.type,
        x: item.x,
        y: item.y,
        w: item.w,
        h: item.h,
        angle: (item.angle || 0) * D2R,
        color: item.color ?? ITEM_DEFS[item.type]?.color ?? null,
      });
    }
  }
  return {
    id: level.id,
    title: level.name,
    description: level.description || 'Custom level',
    difficulty: 'Custom',
    group: 'custom',
    par: level.par,
    custom: true,
    customId: level.id,
    bounds: { x: 0, y: 0, w: map.w, h: map.h },
    bg: map.bg,
    start: { x: start.x, y: start.y, angle: (start.angle || 0) * D2R },
    targets: [{
      x: target.x,
      y: target.y,
      w: target.w,
      h: target.h,
      angle: (target.angle || 0) * D2R,
      headings: [(target.heading || 0) * D2R],
      tol: 10,
      requireStop: true,
      // Bay rule: tail to the back line, sides inside, nose may stick out.
      // The deep direction is behind the car, opposite the required heading.
      parkDeep: ((target.heading || 0) + 180) * D2R,
    }],
    obstacles,
    scenery,
  };
}

// ------------------------------------------------------------------- storage
// Every function takes an optional storage (localStorage-like) for testing;
// pass undefined for the browser default, null for "no storage". All access
// is wrapped: unavailable or corrupt storage yields empty results, not throws.

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readKey(storage, key) {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const value = store.getItem(key);
    return value === undefined ? null : value;
  } catch {
    return null;
  }
}

function writeKey(storage, key, value) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeKey(storage, key) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** All saved custom levels; corrupt entries are dropped. */
export function loadCustomLevels(storage) {
  const text = readKey(storage, CUSTOM_LEVELS_KEY);
  if (!text) return [];
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const levels = [];
  for (const raw of parsed) {
    const result = sanitizeLevel(raw);
    if (result.ok) levels.push(result.level);
  }
  return levels;
}

export function saveCustomLevels(levels, storage) {
  if (!Array.isArray(levels)) return false;
  try {
    return writeKey(storage, CUSTOM_LEVELS_KEY, JSON.stringify(levels));
  } catch {
    return false;
  }
}

/**
 * Insert or replace (by id) a level in the library, stamping updatedAt.
 * Returns the saved (sanitized) level, or null if the level is invalid or
 * storage is unavailable.
 */
export function upsertCustomLevel(level, storage) {
  if (!isObject(level)) return null;
  const result = sanitizeLevel({ ...level, updatedAt: nowISO() });
  if (!result.ok) return null;
  const saved = result.level;
  const levels = loadCustomLevels(storage);
  const index = levels.findIndex((l) => l.id === saved.id);
  if (index >= 0) levels[index] = saved;
  else levels.push(saved);
  return saveCustomLevels(levels, storage) ? saved : null;
}

export function getCustomLevel(id, storage) {
  return loadCustomLevels(storage).find((l) => l.id === id) || null;
}

/** True when a level was actually removed. */
export function deleteCustomLevel(id, storage) {
  const levels = loadCustomLevels(storage);
  const remaining = levels.filter((l) => l.id !== id);
  if (remaining.length === levels.length) return false;
  return saveCustomLevels(remaining, storage);
}

const draftKey = (id) => CUSTOM_DRAFT_KEY_PREFIX + String(id);

/**
 * Autosave a work-in-progress draft. Drafts are stored as-is (not sanitized)
 * so half-finished edits survive; loadDraft cleans them up when it can.
 */
export function saveDraft(level, storage) {
  if (!isObject(level) || !level.id) return false;
  try {
    return writeKey(storage, draftKey(level.id), JSON.stringify({ savedAt: nowISO(), level: deepClone(level) }));
  } catch {
    return false;
  }
}

/** { savedAt, level } or null when there is no usable draft. */
export function loadDraft(id, storage) {
  const text = readKey(storage, draftKey(id));
  if (!text) return null;
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(parsed)) return null;
  // Tolerate a bare level stored without the { savedAt, level } wrapper.
  const rawLevel = isObject(parsed.level) ? parsed.level : parsed;
  if (!isObject(rawLevel) || !isObject(rawLevel.map) || !isObject(rawLevel.start) || !isObject(rawLevel.target)) {
    return null;
  }
  const result = sanitizeLevel(rawLevel);
  return {
    savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : null,
    level: result.ok ? result.level : deepClone(rawLevel),
  };
}

export function clearDraft(id, storage) {
  return removeKey(storage, draftKey(id));
}

// ------------------------------------------------------------------ download

function levelFileName(level) {
  const base = String(level?.name ?? '')
    .replace(/[^A-Za-z0-9 _-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'custom-level'}.parking-level.json`;
}

/** Download the level as a JSON file. Returns false outside a browser. */
export function downloadLevel(level) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined'
      || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }
  let url = null;
  try {
    const blob = new Blob([serializeExport(level)], { type: 'application/json' });
    url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = levelFileName(level);
    if (document.body) document.body.appendChild(a);
    a.click();
    if (a.remove) a.remove();
    return true;
  } catch {
    return false;
  } finally {
    if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
  }
}
