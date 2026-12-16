// localStorage persistence (all access wrapped – storage may be unavailable).

const PREFIX = 'parksim.v1.';

function read(key, fallback) {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* ignore */ }
}

/**
 * Best results, recorded per vehicle: { [scenarioId]: { [vehicleId]: { reversals, crashes } } }.
 * Records written before vehicles existed are flat ({ [scenarioId]: { reversals, crashes } })
 * and count as the default vehicle's. Presence means completed. Records from the old
 * time-based version have no `reversals`; they still count as completed.
 */
const DEFAULT_VEHICLE = 'hatchback';

function normalizeProgress(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const [id, rec] of Object.entries(p)) {
    if (!rec || typeof rec !== 'object') continue;
    if (typeof rec.crashes === 'number' || 'reversals' in rec) {
      out[id] = { [DEFAULT_VEHICLE]: rec }; // legacy flat record
    } else {
      out[id] = rec;
    }
    for (const r of Object.values(out[id])) {
      if (r && typeof r === 'object' && typeof r.reversals !== 'number') r.reversals = null;
    }
  }
  return out;
}

/** Flat { [scenarioId]: { reversals, crashes } } best results for one vehicle. */
export function loadProgress(vehicleId = DEFAULT_VEHICLE) {
  const all = normalizeProgress(read('progress', {}));
  const out = {};
  for (const [id, byVehicle] of Object.entries(all)) {
    if (byVehicle[vehicleId]) out[id] = byVehicle[vehicleId];
  }
  return out;
}

/** Fewer crashes first, then fewer reversals. */
export function isBetter(a, b) {
  if (!b) return true;
  if (a.crashes !== b.crashes) return a.crashes < b.crashes;
  return b.reversals === null || a.reversals < b.reversals;
}

/** Perfect = no crashes and no more reversals than the scenario's par. */
export function isPerfect(rec, par) {
  return !!rec && rec.crashes === 0 && rec.reversals !== null && rec.reversals <= par;
}

/** Store a finished run for a vehicle; returns { best, isNewBest, previous }. */
export function recordResult(id, result, vehicleId = DEFAULT_VEHICLE) {
  const all = normalizeProgress(read('progress', {}));
  const byVehicle = all[id] || (all[id] = {});
  const previous = byVehicle[vehicleId] || null;
  const isNewBest = isBetter(result, previous);
  if (isNewBest) {
    byVehicle[vehicleId] = { reversals: result.reversals, crashes: result.crashes };
    write('progress', all);
  }
  return { best: byVehicle[vehicleId], isNewBest, previous };
}

/** Selected vehicle id (validated by the caller against the vehicle list). */
export function loadVehicleId() {
  const v = read('vehicle', null);
  return typeof v === 'string' ? v : null;
}

export function saveVehicleId(id) {
  write('vehicle', id);
}

const DEFAULT_SETTINGS = {
  sensors: true,
  trail: true,
  touch: null,        // null = auto-detect
  hiRes: null,        // full pixel density; null = auto (off on touch devices)
  cacheScene: true,   // draw static scenery from a pre-rendered bitmap (test: compare FPS)
  sound: true,
};

export function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...read('settings', {}) };
}

export function saveSettings(s) {
  write('settings', s);
}
