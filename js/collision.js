// Oriented-rectangle geometry. A rect is {x, y, hw, hh, angle}: centre, half extents
// (hw along the angle direction, hh perpendicular), rotation in radians.

export function corners(r) {
  const c = Math.cos(r.angle), s = Math.sin(r.angle);
  const ax = c * r.hw, ay = s * r.hw;   // half-length axis
  const bx = -s * r.hh, by = c * r.hh;  // half-width axis
  return [
    [r.x + ax + bx, r.y + ay + by],
    [r.x + ax - bx, r.y + ay - by],
    [r.x - ax - bx, r.y - ay - by],
    [r.x - ax + bx, r.y - ay + by],
  ];
}

export function boundingRadius(r) {
  return Math.hypot(r.hw, r.hh);
}

function projectRadius(r, axX, axY) {
  const c = Math.cos(r.angle), s = Math.sin(r.angle);
  return r.hw * Math.abs(c * axX + s * axY) + r.hh * Math.abs(-s * axX + c * axY);
}

/** Separating-axis test for two oriented rectangles. */
export function rectsOverlap(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const rr = boundingRadius(a) + boundingRadius(b);
  if (dx * dx + dy * dy > rr * rr) return false;
  const axes = [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2];
  for (const ang of axes) {
    const ax = Math.cos(ang), ay = Math.sin(ang);
    const dist = Math.abs(dx * ax + dy * ay);
    if (dist > projectRadius(a, ax, ay) + projectRadius(b, ax, ay)) return false;
  }
  return true;
}

export function pointInRect(px, py, r, margin = 0) {
  const c = Math.cos(r.angle), s = Math.sin(r.angle);
  const dx = px - r.x, dy = py - r.y;
  const lx = dx * c + dy * s, ly = -dx * s + dy * c;
  return Math.abs(lx) <= r.hw + margin && Math.abs(ly) <= r.hh + margin;
}

function segIntersect(p1, p2, p3, p4) {
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
  const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
}

// ---------------------------------------------------------------- shapes
//
// Collision shapes that follow what is drawn, on top of the rect fields:
//   shape: 'car'    → chamfered octagon. The photorealistic sprites taper at
//                     the nose/tail, so the rect's sharp corners are empty
//                     (transparent) and must not collide. The chamfer cuts
//                     CAR_CUT_X along the length and CAR_CUT_Y across the
//                     width at each corner (≈ the sprite silhouette).
//   shape: 'circle' → circle of radius `circle` (cones, tree trunks).
//   (absent)        → the plain rect (walls, bounds, barriers: exact).
// rectsOverlap above stays the pure-rect test for callers that want the
// conservative box (editor overlap validation, target fitting).

export const CAR_CUT_X = 0.35; // chamfer run along the car's length (m)
export const CAR_CUT_Y = 0.28; // chamfer run across the car's width (m)

const isCircle = (r) => r.shape === 'circle';
const circleRadius = (r) => r.circle ?? Math.min(r.hw, r.hh);

/** World-space polygon points of a shape (circles approximated by a 16-gon). */
export function shapePoints(r) {
  const c = Math.cos(r.angle || 0), s = Math.sin(r.angle || 0);
  const toWorld = ([lx, ly]) => [r.x + lx * c - ly * s, r.y + lx * s + ly * c];
  if (isCircle(r)) {
    const rad = circleRadius(r), pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pts.push([r.x + rad * Math.cos(a), r.y + rad * Math.sin(a)]);
    }
    return pts;
  }
  if (r.shape !== 'car') return corners(r);
  const cx = Math.min(CAR_CUT_X, r.hw * 0.45);
  const cy = Math.min(CAR_CUT_Y, r.hh * 0.55);
  const { hw, hh } = r;
  return [
    [hw - cx, -hh], [hw, -hh + cy], [hw, hh - cy], [hw - cx, hh],
    [-hw + cx, hh], [-hw, hh - cy], [-hw, -hh + cy], [-hw + cx, -hh],
  ].map(toWorld);
}

/** Is a world point inside shape r (grown by `margin`)? */
export function pointInShape(px, py, r, margin = 0) {
  if (isCircle(r)) return Math.hypot(px - r.x, py - r.y) <= circleRadius(r) + margin;
  if (r.shape !== 'car') return pointInRect(px, py, r, margin);
  const c = Math.cos(r.angle), s = Math.sin(r.angle);
  const dx = px - r.x, dy = py - r.y;
  const lx = Math.abs(dx * c + dy * s), ly = Math.abs(-dx * s + dy * c);
  if (lx > r.hw + margin || ly > r.hh + margin) return false;
  const cx = Math.min(CAR_CUT_X, r.hw * 0.45);
  const cy = Math.min(CAR_CUT_Y, r.hh * 0.55);
  // Corner region: inside only below the chamfer line.
  const ex = lx - (r.hw - cx), ey = ly - (r.hh - cy);
  return ex <= 0 || ey <= 0 || ex / cx + ey / cy <= 1 + margin / Math.min(cx, cy);
}

function projectPoints(pts, ax, ay) {
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of pts) {
    const d = x * ax + y * ay;
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return [lo, hi];
}

/**
 * Separating-axis test for two collision shapes (rect / car octagon / circle
 * in any combination). Touching counts as overlapping, as in rectsOverlap.
 */
export function shapesOverlap(a, b) {
  const rr = boundingRadius(a) + boundingRadius(b);
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * dx + dy * dy > rr * rr) return false;
  if (isCircle(a) && isCircle(b)) {
    return Math.hypot(dx, dy) <= circleRadius(a) + circleRadius(b);
  }
  const pa = shapePoints(a), pb = shapePoints(b);
  const axes = [];
  for (const pts of [pa, pb]) {
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      const ex = x2 - x1, ey = y2 - y1, len = Math.hypot(ex, ey);
      if (len > 1e-9) axes.push([-ey / len, ex / len]);
    }
  }
  // Circle vs polygon also needs the axis from the closest polygon vertex.
  for (const [circ, pts] of [[a, pb], [b, pa]]) {
    if (!isCircle(circ)) continue;
    let best = null, bestD = Infinity;
    for (const [x, y] of pts) {
      const d = (x - circ.x) ** 2 + (y - circ.y) ** 2;
      if (d < bestD) { bestD = d; best = [x, y]; }
    }
    const len = Math.sqrt(bestD);
    if (len > 1e-9) axes.push([(best[0] - circ.x) / len, (best[1] - circ.y) / len]);
  }
  const range = (pts, circ, ax, ay) => {
    if (!circ) return projectPoints(pts, ax, ay);
    const d = circ.x * ax + circ.y * ay, rad = circleRadius(circ);
    return [d - rad, d + rad];
  };
  for (const [ax, ay] of axes) {
    const [alo, ahi] = range(pa, isCircle(a) ? a : null, ax, ay);
    const [blo, bhi] = range(pb, isCircle(b) ? b : null, ax, ay);
    if (ahi < blo || bhi < alo) return false;
  }
  return true;
}

/** Rough contact point of two overlapping shapes: mean of vertices inside the other + edge crossings. */
export function contactPoint(a, b) {
  const ca = shapePoints(a), cb = shapePoints(b);
  const pts = [];
  for (const p of ca) if (pointInShape(p[0], p[1], b)) pts.push(p);
  for (const p of cb) if (pointInShape(p[0], p[1], a)) pts.push(p);
  for (let i = 0; i < ca.length; i++) {
    for (let j = 0; j < cb.length; j++) {
      const q = segIntersect(ca[i], ca[(i + 1) % ca.length], cb[j], cb[(j + 1) % cb.length]);
      if (q) pts.push(q);
    }
  }
  if (!pts.length) return [(a.x + b.x) / 2, (a.y + b.y) / 2];
  let sx = 0, sy = 0;
  for (const p of pts) { sx += p[0]; sy += p[1]; }
  return [sx / pts.length, sy / pts.length];
}

/** Distance along a ray (unit direction) to a rect, or Infinity if missed within maxT. */
export function rayRect(ox, oy, dx, dy, r, maxT) {
  const c = Math.cos(r.angle), s = Math.sin(r.angle);
  const rx = ox - r.x, ry = oy - r.y;
  const lox = rx * c + ry * s, loy = -rx * s + ry * c;
  const ldx = dx * c + dy * s, ldy = -dx * s + dy * c;
  let tmin = -Infinity, tmax = Infinity;
  const slab = (o, d, h) => {
    if (Math.abs(d) < 1e-9) return Math.abs(o) <= h;
    let t1 = (-h - o) / d, t2 = (h - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    return tmin <= tmax;
  };
  if (!slab(lox, ldx, r.hw) || !slab(loy, ldy, r.hh)) return Infinity;
  if (tmax < 0) return Infinity;
  const t = Math.max(0, tmin);
  return t <= maxT ? t : Infinity;
}
