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
  // Silhouette polygons carry their own radius (mirrors stick out past hh).
  return r.radius ?? Math.hypot(r.hw, r.hh);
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
//   shape: 'poly'   → `points`: local-frame polygon traced from the sprite's
//                     alpha contour (js/silhouettes.js, mirrors included).
//                     This is the precise shape: what you see is what hits.
//                     It is non-convex (mirror notches), so overlap uses
//                     exact segment intersection + containment, not SAT.
//   shape: 'car'    → chamfered octagon, the fallback while a sprite is
//                     still loading (vector drawing): the rect's sharp
//                     corners are empty and must not collide. The chamfer
//                     cuts CAR_CUT_X along the length and CAR_CUT_Y across
//                     the width at each corner.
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
  if (r.shape === 'poly' && r.points) return r.points.map(toWorld);
  if (r.shape !== 'car') return corners(r);
  const cx = Math.min(CAR_CUT_X, r.hw * 0.45);
  const cy = Math.min(CAR_CUT_Y, r.hh * 0.55);
  const { hw, hh } = r;
  return [
    [hw - cx, -hh], [hw, -hh + cy], [hw, hh - cy], [hw - cx, hh],
    [-hw + cx, hh], [-hw, hh - cy], [-hw, -hh + cy], [-hw + cx, -hh],
  ].map(toWorld);
}

/** Ray-casting point-in-polygon (boundary counts as inside). */
function pointInPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py)
        && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from point to segment. */
function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0
    : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Inclusive segment-segment intersection (touching/collinear counts). */
function segsIntersect(p1, p2, p3, p4) {
  const d1 = (p4[0] - p3[0]) * (p1[1] - p3[1]) - (p4[1] - p3[1]) * (p1[0] - p3[0]);
  const d2 = (p4[0] - p3[0]) * (p2[1] - p3[1]) - (p4[1] - p3[1]) * (p2[0] - p3[0]);
  const d3 = (p2[0] - p1[0]) * (p3[1] - p1[1]) - (p2[1] - p1[1]) * (p3[0] - p1[0]);
  const d4 = (p2[0] - p1[0]) * (p4[1] - p1[1]) - (p2[1] - p1[1]) * (p4[0] - p1[0]);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
      && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  const onSeg = (p, a, b) => Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0])
    && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
  return (d1 === 0 && onSeg(p1, p3, p4)) || (d2 === 0 && onSeg(p2, p3, p4))
    || (d3 === 0 && onSeg(p3, p1, p2)) || (d4 === 0 && onSeg(p4, p1, p2));
}

/** Is a world point inside shape r (grown by `margin`)? */
export function pointInShape(px, py, r, margin = 0) {
  if (isCircle(r)) return Math.hypot(px - r.x, py - r.y) <= circleRadius(r) + margin;
  if (r.shape === 'poly' && r.points) {
    const c = Math.cos(r.angle || 0), s = Math.sin(r.angle || 0);
    const dx = px - r.x, dy = py - r.y;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;
    if (pointInPolygon(lx, ly, r.points)) return true;
    if (!margin) return false;
    return r.points.some((p, i) => segDist(lx, ly, p, r.points[(i + 1) % r.points.length]) <= margin);
  }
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

/**
 * Exact overlap test for two collision shapes (silhouette polygon / car
 * octagon / rect / circle in any combination). Touching counts as
 * overlapping, as in rectsOverlap. Broad-phase is the bounding-radius
 * check; polygons then go through AABB rejection, segment intersection
 * (with per-segment bbox rejection) and a containment test — exact for
 * the non-convex silhouette, where SAT would false-positive in the
 * mirror notches.
 */
export function shapesOverlap(a, b) {
  const rr = boundingRadius(a) + boundingRadius(b);
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * dx + dy * dy > rr * rr) return false;
  if (isCircle(a) && isCircle(b)) {
    return Math.hypot(dx, dy) <= circleRadius(a) + circleRadius(b);
  }
  if (isCircle(a) || isCircle(b)) {
    const circ = isCircle(a) ? a : b;
    const other = isCircle(a) ? b : a;
    const pts = shapePoints(other);
    if (pointInPolygon(circ.x, circ.y, pts)) return true;
    const rad = circleRadius(circ);
    return pts.some((p, i) => segDist(circ.x, circ.y, p, pts[(i + 1) % pts.length]) <= rad);
  }
  const pa = shapePoints(a), pb = shapePoints(b);
  // AABB rejection.
  let aMinX = Infinity, aMaxX = -Infinity, aMinY = Infinity, aMaxY = -Infinity;
  for (const [x, y] of pa) {
    if (x < aMinX) aMinX = x; if (x > aMaxX) aMaxX = x;
    if (y < aMinY) aMinY = y; if (y > aMaxY) aMaxY = y;
  }
  let bMinX = Infinity, bMaxX = -Infinity, bMinY = Infinity, bMaxY = -Infinity;
  for (const [x, y] of pb) {
    if (x < bMinX) bMinX = x; if (x > bMaxX) bMaxX = x;
    if (y < bMinY) bMinY = y; if (y > bMaxY) bMaxY = y;
  }
  if (aMaxX < bMinX || bMaxX < aMinX || aMaxY < bMinY || bMaxY < aMinY) return false;
  for (let i = 0; i < pa.length; i++) {
    const p1 = pa[i], p2 = pa[(i + 1) % pa.length];
    const minX = Math.min(p1[0], p2[0]), maxX = Math.max(p1[0], p2[0]);
    const minY = Math.min(p1[1], p2[1]), maxY = Math.max(p1[1], p2[1]);
    if (maxX < bMinX || minX > bMaxX || maxY < bMinY || minY > bMaxY) continue;
    for (let j = 0; j < pb.length; j++) {
      const p3 = pb[j], p4 = pb[(j + 1) % pb.length];
      if (Math.max(p3[0], p4[0]) < minX || Math.min(p3[0], p4[0]) > maxX
          || Math.max(p3[1], p4[1]) < minY || Math.min(p3[1], p4[1]) > maxY) continue;
      if (segsIntersect(p1, p2, p3, p4)) return true;
    }
  }
  // No edge crossings: overlap only if one shape contains the other.
  return pointInPolygon(pa[0][0], pa[0][1], pb)
    || pointInPolygon(pb[0][0], pb[0][1], pa);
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

/**
 * Distance along a ray (unit direction) to a collision shape, or Infinity
 * if missed within maxT. Rects keep the fast slab test; silhouette
 * polygons and circles are tested exactly, so the parking sensors report
 * the same outline the collision uses (mirrors included).
 */
export function rayShape(ox, oy, dx, dy, r, maxT) {
  if (isCircle(r)) {
    const rx = ox - r.x, ry = oy - r.y, rad = circleRadius(r);
    const b = rx * dx + ry * dy;
    const c = rx * rx + ry * ry - rad * rad;
    if (c <= 0) return 0;
    const disc = b * b - c;
    if (disc < 0) return Infinity;
    const t = -b - Math.sqrt(disc);
    return t >= 0 && t <= maxT ? t : Infinity;
  }
  if (r.shape !== 'poly' || !r.points) return rayRect(ox, oy, dx, dy, r, maxT);
  // Bounding-circle prefilter before walking ~85 edges.
  const rx = ox - r.x, ry = oy - r.y, rad = boundingRadius(r);
  const b = rx * dx + ry * dy;
  if (b > 0 && rx * rx + ry * ry > rad * rad) return Infinity;
  if (b * b - (rx * rx + ry * ry - rad * rad) < 0) return Infinity;
  const pts = shapePoints(r);
  if (pointInPolygon(ox, oy, pts)) return 0;
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const ex = bx - ax, ey = by - ay;
    const denom = dx * ey - dy * ex;
    if (Math.abs(denom) < 1e-12) continue;
    const t = ((ax - ox) * ey - (ay - oy) * ex) / denom;
    const u = ((ax - ox) * dy - (ay - oy) * dx) / denom;
    if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
  }
  return best <= maxT ? best : Infinity;
}
