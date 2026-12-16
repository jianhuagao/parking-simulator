// Player car constants and kinematics (kinematic bicycle model, rear-axle reference).
// World units are metres; x → right, y → down (canvas convention), angles in radians,
// positive angle = clockwise on screen. Positive steer = turn right.
//
// The player can pick from VEHICLES (sizes of current China-market reference cars;
// width is the body without mirrors). CAR is a single mutable object holding the
// current vehicle's dimensions plus shared dynamics, so every module that imports
// CAR sees a vehicle switch immediately. The default vehicle reproduces the
// original car exactly.

import { SILHOUETTES } from './silhouettes.js';

const D2R = Math.PI / 180;

export const DEFAULT_VEHICLE_ID = 'hatchback';

/**
 * Selectable vehicles. length/width/wheelbase are the reference cars' published
 * dimensions; rearOverhang is a realistic split of the remaining length (the
 * front overhang is length − wheelbase − rearOverhang), track ≈ width − 0.27.
 * maxSteer is the front-wheel angle at full lock, smaller for bigger cars.
 * spriteBodyFrac is the measured body width as a fraction of the sprite
 * image width (mirrors excluded; mean of front-fender and door widths from
 * the alpha silhouette), so the drawn body is exactly `width` wide.
 */
export const VEHICLES = [
  { id: 'hatchback', label: '紧凑两厢', ref: '默认车型', bodyType: 'hatch',
    length: 4.380, width: 1.830, wheelbase: 2.700, rearOverhang: 0.78, track: 1.56,
    maxSteerDeg: 35, tireLen: 0.64, tireWid: 0.22,
    spriteBodyFrac: 0.92,
    style: { cabR: -0.72, cabF: 0.40, roofR: -0.58, roofF: 0.10, rearCorner: 0.30, nose: 0.72,
      frontW: 0.94, rearW: 0.97, noseTip: 0.52, glassIn: 0.15, roofIn: 0.26, sunroof: 'small',
      head: 'swept', tail: 'wrap', grille: 'trapezoid', mirror: 'std', fin: true, exhaust: 'single',
      crease: 0.5, arch: 0, spokes: 5 } },
  { id: 'mini', label: '小型车', ref: 'MINI Cooper 三门', bodyType: 'hatch',
    length: 3.876, width: 1.744, wheelbase: 2.495, rearOverhang: 0.62, track: 1.50,
    maxSteerDeg: 38, tireLen: 0.60, tireWid: 0.205,
    spriteBodyFrac: 0.85,
    style: { cabR: -0.78, cabF: 0.34, roofR: -0.70, roofF: 0.06, rearCorner: 0.42, nose: 0.55,
      frontW: 0.97, rearW: 0.98, noseTip: 0.62, glassIn: 0.17, roofIn: 0.24, sunroof: 'none', roofDark: true,
      head: 'round', tail: 'mini', grille: 'mini', mirror: 'round', fin: false, exhaust: 'center',
      crease: 0.15, arch: 0.5, spokes: 5, stripes: true } },
  { id: 'sylphy', label: 'A级车', ref: '日产轩逸', bodyType: 'sedan',
    length: 4.652, width: 1.815, wheelbase: 2.712, rearOverhang: 1.02, track: 1.55,
    maxSteerDeg: 35, tireLen: 0.65, tireWid: 0.215,
    spriteBodyFrac: 0.87,
    style: { cabR: -0.58, cabF: 0.36, roofR: -0.40, roofF: 0.06, rearCorner: 0.22, nose: 0.80,
      frontW: 0.92, rearW: 0.94, noseTip: 0.48, glassIn: 0.16, roofIn: 0.27, sunroof: 'small',
      head: 'boomerang', tail: 'boomerang', grille: 'vmotion', mirror: 'std', fin: true, exhaust: 'hidden',
      crease: 0.8, arch: 0, spokes: 5 } },
  { id: 's60', label: 'B级车', ref: '沃尔沃 S60', bodyType: 'sedan',
    length: 4.778, width: 1.850, wheelbase: 2.872, rearOverhang: 1.03, track: 1.60,
    maxSteerDeg: 35, tireLen: 0.66, tireWid: 0.225,
    spriteBodyFrac: 0.88,
    style: { cabR: -0.60, cabF: 0.36, roofR: -0.42, roofF: 0.05, rearCorner: 0.16, nose: 0.88,
      frontW: 0.93, rearW: 0.96, noseTip: 0.50, glassIn: 0.15, roofIn: 0.26, sunroof: 'small',
      head: 'thor', tail: 'cshape', grille: 'volvo', mirror: 'std', fin: true, exhaust: 'dual',
      crease: 0.65, arch: 0.3, spokes: 5 } },
  { id: 'bmw530li', label: 'C级车', ref: '宝马 530Li', bodyType: 'sedan',
    length: 5.175, width: 1.900, wheelbase: 3.105, rearOverhang: 1.10, track: 1.64,
    maxSteerDeg: 34, tireLen: 0.69, tireWid: 0.245,
    spriteBodyFrac: 0.86,
    style: { cabR: -0.56, cabF: 0.34, roofR: -0.38, roofF: 0.04, rearCorner: 0.15, nose: 0.95,
      frontW: 0.94, rearW: 0.97, noseTip: 0.54, glassIn: 0.15, roofIn: 0.27, sunroof: 'pano',
      head: 'angel', tail: 'bmwl', grille: 'kidney', mirror: 'std', fin: true, exhaust: 'dual',
      crease: 0.7, arch: 0.4, spokes: 5 } },
  { id: 'maybach', label: 'D级车', ref: '迈巴赫 S 级', bodyType: 'sedan',
    length: 5.469, width: 1.921, wheelbase: 3.396, rearOverhang: 1.20, track: 1.67,
    maxSteerDeg: 33, tireLen: 0.71, tireWid: 0.255,
    spriteBodyFrac: 0.88,
    style: { cabR: -0.52, cabF: 0.30, roofR: -0.36, roofF: 0.02, rearCorner: 0.14, nose: 0.92,
      frontW: 0.94, rearW: 0.96, noseTip: 0.55, glassIn: 0.16, roofIn: 0.28, sunroof: 'pano',
      head: 'triangle', tail: 'fullbar', grille: 'maybach', mirror: 'std', fin: true, exhaust: 'dual',
      crease: 0.45, arch: 0.2, spokes: 10, chromeLine: true } },
  { id: 'xc60', label: '中型SUV', ref: '沃尔沃 XC60', bodyType: 'suv',
    length: 4.708, width: 1.902, wheelbase: 2.865, rearOverhang: 1.00, track: 1.65,
    maxSteerDeg: 35, tireLen: 0.70, tireWid: 0.255,
    spriteBodyFrac: 0.85,
    style: { cabR: -0.86, cabF: 0.38, roofR: -0.78, roofF: 0.08, rearCorner: 0.14, nose: 0.70,
      frontW: 0.95, rearW: 0.98, noseTip: 0.56, glassIn: 0.14, roofIn: 0.24, sunroof: 'pano', rails: true,
      head: 'thor', tail: 'axe', grille: 'volvo', mirror: 'suv', fin: true, exhaust: 'dual',
      crease: 0.55, arch: 0.7, spokes: 5 } },
  { id: 'bmwx5', label: '中大型SUV', ref: '宝马 X5 长轴', bodyType: 'suv',
    length: 5.060, width: 2.004, wheelbase: 3.105, rearOverhang: 1.02, track: 1.69,
    maxSteerDeg: 34, tireLen: 0.73, tireWid: 0.275,
    spriteBodyFrac: 0.88,
    style: { cabR: -0.84, cabF: 0.38, roofR: -0.74, roofF: 0.08, rearCorner: 0.16, nose: 0.78,
      frontW: 0.96, rearW: 0.99, noseTip: 0.58, glassIn: 0.14, roofIn: 0.25, sunroof: 'pano', rails: true,
      head: 'angel', tail: 'bmwx', grille: 'kidneyBig', mirror: 'suv', fin: true, exhaust: 'dual',
      crease: 0.75, arch: 1, spokes: 5 } },
  { id: 'gls', label: '大型SUV', ref: '奔驰 GLS', bodyType: 'suv',
    length: 5.210, width: 2.030, wheelbase: 3.135, rearOverhang: 1.08, track: 1.72,
    maxSteerDeg: 32.5, tireLen: 0.75, tireWid: 0.275,
    spriteBodyFrac: 0.90,
    style: { cabR: -0.88, cabF: 0.40, roofR: -0.80, roofF: 0.10, rearCorner: 0.12, nose: 0.68,
      frontW: 0.96, rearW: 0.99, noseTip: 0.60, glassIn: 0.14, roofIn: 0.24, sunroof: 'pano', rails: true,
      head: 'doublebar', tail: 'glsbar', grille: 'gls', mirror: 'suv', fin: true, exhaust: 'dual',
      crease: 0.4, arch: 0.8, spokes: 5 } },
  { id: 'lexuslm', label: 'MPV', ref: '雷克萨斯 LM', bodyType: 'mpv',
    length: 5.125, width: 1.890, wheelbase: 3.000, rearOverhang: 1.10, track: 1.62,
    maxSteerDeg: 33, tireLen: 0.68, tireWid: 0.235,
    spriteBodyFrac: 0.82,
    style: { cabR: -0.92, cabF: 0.58, roofR: -0.84, roofF: 0.38, rearCorner: 0.10, nose: 0.50,
      frontW: 0.95, rearW: 0.99, noseTip: 0.58, glassIn: 0.13, roofIn: 0.22, sunroof: 'dual',
      head: 'split', tail: 'lmbar', grille: 'spindle', mirror: 'suv', fin: true, exhaust: 'hidden',
      crease: 0.3, arch: 0.4, spokes: 7, slidingRail: true } },
];

export function getVehicle(id) {
  return VEHICLES.find((v) => v.id === id) || null;
}

/** Front overhang implied by a vehicle's dimensions. */
export const frontOverhang = (v) => v.length - v.wheelbase - v.rearOverhang;

export const CAR = {
  id: DEFAULT_VEHICLE_ID,
  bodyType: 'hatch',
  length: 4.38,        // Ford Focus-ish hatchback
  width: 1.83,
  wheelbase: 2.70,
  track: 1.56,
  rearOverhang: 0.78,
  maxSteer: 35 * D2R,  // front-wheel angle at full lock
  steerRate: 60 * D2R, // front-wheel angle change per second while a key is held
  autoCenterPerMetre: 9 * D2R, // self-centring per metre driven with no steering input (~4 m from full lock)
  maxFwd: 5.0,         // m/s (18 km/h)
  maxRev: 3.6,         // m/s (13 km/h)
  accel: 3.2,          // m/s²
  brake: 9.0,          // m/s² when pressing the opposite pedal
  coast: 2.8,          // m/s² rolling deceleration with no pedal
  tireLen: 0.64,
  tireWid: 0.22,
};
// Distance from the rear axle to the centre of the body.
CAR.centerOffset = CAR.length / 2 - CAR.rearOverhang;

/** The currently selected vehicle definition. */
export function currentVehicle() {
  return getVehicle(CAR.id) || VEHICLES[0];
}

/**
 * Switch the player car to vehicle `id` (unknown ids fall back to the default).
 * Mutates CAR in place; returns the vehicle now in effect.
 */
export function setVehicle(id) {
  const v = getVehicle(id) || VEHICLES[0];
  CAR.id = v.id;
  CAR.bodyType = v.bodyType;
  CAR.length = v.length;
  CAR.width = v.width;
  CAR.wheelbase = v.wheelbase;
  CAR.track = v.track;
  CAR.rearOverhang = v.rearOverhang;
  CAR.maxSteer = v.maxSteerDeg * D2R;
  CAR.tireLen = v.tireLen;
  CAR.tireWid = v.tireWid;
  CAR.centerOffset = CAR.length / 2 - CAR.rearOverhang;
  return v;
}

/** Convert a body-centre pose {x, y, angle} to a rear-axle pose {x, y, theta}. */
export function centerToRear({ x, y, angle }) {
  const c = CAR.centerOffset;
  return { x: x - c * Math.cos(angle), y: y - c * Math.sin(angle), theta: angle };
}

/**
 * On-screen size (metres) of a car sprite drawn for a car of length×width:
 * exactly as long as the car, and wider than the body by 1/spriteBodyFrac
 * because the image includes the mirrors. render.js draws with this and
 * silhouettePoints() collides with this, so picture and physics cannot drift.
 */
export function spriteDrawSize(length, width, frac) {
  return { drawL: length, drawW: width / frac };
}

const silhouetteCache = new Map();

/**
 * Collision polygon of vehicle `id`'s sprite silhouette (alpha contour,
 * mirrors included) in the car's local frame (x forward, y right, origin
 * at the body centre), scaled to a car of length×width — for the player
 * that's its real size, for a parked car the obstacle's drawn size.
 * Returns null for an unknown vehicle.
 */
export function silhouettePoints(id, length, width) {
  const key = `${id}|${length}|${width}`;
  let pts = silhouetteCache.get(key);
  if (pts) return pts;
  const raw = SILHOUETTES[id];
  const veh = getVehicle(id);
  if (!raw || !veh) return null;
  const { drawL, drawW } = spriteDrawSize(length, width, veh.spriteBodyFrac);
  pts = raw.map(([u, v]) => [(0.5 - v) * drawL, (u - 0.5) * drawW]);
  silhouetteCache.set(key, pts);
  return pts;
}

/** Bounding radius of a local polygon (for collision broad-phase). */
export function polygonRadius(pts) {
  let r = 0;
  for (const [x, y] of pts) r = Math.max(r, Math.hypot(x, y));
  return r;
}

/**
 * Body rectangle (centre + half extents + angle) for a rear-axle pose.
 * With `silhouette` (the sprite has loaded and is what's drawn) collision
 * uses the sprite's alpha-contour polygon; otherwise the chamfered
 * octagon that approximates the vector fallback drawing.
 */
export function bodyRect(p, silhouette = false) {
  const c = CAR.centerOffset;
  const body = {
    x: p.x + c * Math.cos(p.theta),
    y: p.y + c * Math.sin(p.theta),
    hw: CAR.length / 2,
    hh: CAR.width / 2,
    angle: p.theta,
    shape: 'car', // collision uses the chamfered octagon, not the sharp rect
  };
  if (silhouette) {
    const pts = silhouettePoints(CAR.id, CAR.length, CAR.width);
    if (pts) {
      body.shape = 'poly';
      body.points = pts;
      body.radius = polygonRadius(pts);
    }
  }
  return body;
}

/** Move the rear axle by arc length ds with front-wheel angle delta (exact arc). */
export function advance(p, ds, delta) {
  if (Math.abs(delta) < 1e-6) {
    return { x: p.x + ds * Math.cos(p.theta), y: p.y + ds * Math.sin(p.theta), theta: p.theta };
  }
  const R = CAR.wheelbase / Math.tan(delta);
  const nt = p.theta + ds / R;
  return {
    x: p.x + R * (Math.sin(nt) - Math.sin(p.theta)),
    y: p.y - R * (Math.cos(nt) - Math.cos(p.theta)),
    theta: nt,
  };
}

/** World positions of the four tyre centres: [frontLeft, frontRight, rearLeft, rearRight]. */
export function wheelPositions(p) {
  const ux = Math.cos(p.theta), uy = Math.sin(p.theta);
  const nx = -uy, ny = ux; // car's right side
  const t = CAR.track / 2, L = CAR.wheelbase;
  const fx = p.x + L * ux, fy = p.y + L * uy;
  return [
    [fx - t * nx, fy - t * ny],
    [fx + t * nx, fy + t * ny],
    [p.x - t * nx, p.y - t * ny],
    [p.x + t * nx, p.y + t * ny],
  ];
}

/** Predict tyre paths for `dist` metres (negative = reversing) at a fixed steer angle. */
export function predictPath(p, delta, dist, step = 0.1) {
  const n = Math.max(1, Math.round(Math.abs(dist) / step));
  const ds = dist / n;
  const out = [wheelPositions(p)];
  let q = p;
  for (let i = 0; i < n; i++) {
    q = advance(q, ds, delta);
    out.push(wheelPositions(q));
  }
  return out;
}

/** Wrap an angle to (-π, π]. */
export function wrapAngle(a) {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}
