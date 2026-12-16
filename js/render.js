// Canvas drawing. After applyCamera() the context works in world metres.
import { CAR, currentVehicle, DEFAULT_VEHICLE_ID, getVehicle, spriteDrawSize, VEHICLES } from './car.js';

// ---------------------------------------------------------------- camera

export function fitCamera(bounds, W, H, padTop = 0, padBottom = 0) {
  const m = 0.4;
  const availH = Math.max(50, H - padTop - padBottom);
  const ppm = Math.min(W / (bounds.w + 2 * m), availH / (bounds.h + 2 * m));
  return {
    ppm,
    cx: bounds.x + bounds.w / 2,
    cy: bounds.y + bounds.h / 2 - (padTop - padBottom) / 2 / ppm,
  };
}

export function followZoom(W, H) {
  return Math.max(14, Math.min(42, Math.min(W, H) / 21));
}

/**
 * cam: { cx, cy, ppm, rot = 0, ox = 0, oy = 0 } – world point (cx, cy) appears at screen
 * (W/2 + ox, H/2 + oy); the world is rotated by `rot` around it.
 */
export function applyCamera(ctx, cam, W, H, dpr) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(W / 2 + (cam.ox || 0), H / 2 + (cam.oy || 0));
  if (cam.rot) ctx.rotate(cam.rot);
  ctx.scale(cam.ppm, cam.ppm);
  ctx.translate(-cam.cx, -cam.cy);
}

// ---------------------------------------------------------------- helpers

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt);
  r = f(r); g = f(g); b = f(b);
  return `rgb(${r},${g},${b})`;
}

// o.color is only honoured as #rrggbb (what shade() can parse); anything else falls back.
function safeColor(color, fallback) {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : fallback;
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function withRect(ctx, o, fn) {
  ctx.save();
  ctx.translate(o.x, o.y);
  if (o.angle) ctx.rotate(o.angle);
  fn(o.w / 2, o.h / 2);
  ctx.restore();
}

function drawText(ctx, text, x, y, size, color, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size / 100, size / 100);
  ctx.font = 'bold 100px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ---------------------------------------------------------------- scenery

function drawTree(ctx, t) {
  const { x, y, r } = t;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.3, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f5d27';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  const seed = Math.abs(Math.sin(x * 12.9898 + y * 78.233)) * 1000;
  ctx.fillStyle = '#3f7a32';
  for (let i = 0; i < 5; i++) {
    const a = seed + i * 1.3;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(160,210,120,0.35)';
  ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, Math.PI * 2); ctx.fill();
}

function drawArrow(ctx, a) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.angle);
  const k = (a.len || 2.4) / 2.4;
  ctx.scale(k, k);
  ctx.fillStyle = 'rgba(236,239,241,0.75)';
  ctx.beginPath();
  ctx.moveTo(-1.2, -0.12); ctx.lineTo(0.35, -0.12); ctx.lineTo(0.35, -0.4);
  ctx.lineTo(1.2, 0); ctx.lineTo(0.35, 0.4); ctx.lineTo(0.35, 0.12); ctx.lineTo(-1.2, 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSceneryItem(ctx, s) {
  switch (s.type) {
    case 'rect':
      withRect(ctx, s, (hw, hh) => {
        ctx.fillStyle = s.fill;
        ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
      });
      break;
    case 'line':
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    case 'tree': drawTree(ctx, s); break;
    case 'arrow': drawArrow(ctx, s); break;
    case 'text': drawText(ctx, s.text, s.x, s.y, s.size, s.color, s.angle || 0); break;
  }
}

export function drawScenery(ctx, scenario, layer) {
  for (const s of scenario.scenery) {
    if ((s.layer || 'ground') === layer) drawSceneryItem(ctx, s);
  }
}

/**
 * Pre-render something into an off-screen bitmap covering the scenario bounds (plus a margin),
 * at `pxPerM` pixels per metre (capped so the bitmap stays within typical GPU texture limits).
 */
export function buildLayer(scenario, pxPerM, draw) {
  const pad = 2, b = scenario.bounds;
  const wM = b.w + 2 * pad, hM = b.h + 2 * pad;
  const k = Math.min(pxPerM, 4096 / wM, 4096 / hM, Math.sqrt(16e6 / (wM * hM)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(wM * k);
  canvas.height = Math.ceil(hM * k);
  const ctx = canvas.getContext('2d');
  ctx.scale(k, k);
  ctx.translate(pad - b.x, pad - b.y);
  draw(ctx);
  return { canvas, x: b.x - pad, y: b.y - pad, w: wM, h: hM };
}

/** Draw a layer from buildLayer() in world coordinates (camera transform already applied). */
export function drawLayer(ctx, layer) {
  ctx.drawImage(layer.canvas, layer.x, layer.y, layer.w, layer.h);
}

export function drawGround(ctx, scenario) {
  const b = scenario.bounds;
  ctx.fillStyle = scenario.bg;
  ctx.fillRect(b.x - 200, b.y - 200, b.w + 400, b.h + 400);
  // Custom levels get a visible perimeter wall so the (solid) map edge can be
  // seen before it is hit. Built-in scenarios are drawn exactly as before.
  if (scenario.custom) drawBoundaryWall(ctx, b);
}

/**
 * Static perimeter wall for custom levels: a concrete base ring just outside
 * `bounds` (inner face flush with the map edge, so no drivable space is lost)
 * with two metal guard rails and posts roughly every 2 m. Purely visual —
 * collision still comes from the invisible bound walls in game.js.
 */
export function drawBoundaryWall(ctx, b) {
  const t = 0.45; // base thickness (m), all of it outside the bounds
  const x0 = b.x - t, y0 = b.y - t, x1 = b.x + b.w + t, y1 = b.y + b.h + t;
  // Soft shadow cast outward onto the ground beyond the wall.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(x0 + 0.07, y1, x1 - x0, 0.16);
  ctx.fillRect(x1, y0 + 0.07, 0.16, y1 - y0);
  // Concrete base: top/bottom span the corners, sides fill between them.
  ctx.fillStyle = '#8d9299';
  ctx.fillRect(x0, y0, x1 - x0, t);
  ctx.fillRect(x0, b.y + b.h, x1 - x0, t);
  ctx.fillRect(x0, b.y, t, b.h);
  ctx.fillRect(b.x + b.w, b.y, t, b.h);
  // Sunlit inner face and dark outer edge, so the wall reads as raised.
  ctx.strokeStyle = '#d9dde2';
  ctx.lineWidth = 0.07;
  ctx.strokeRect(b.x - 0.035, b.y - 0.035, b.w + 0.07, b.h + 0.07);
  ctx.strokeStyle = '#4c5258';
  ctx.lineWidth = 0.06;
  ctx.strokeRect(x0 + 0.03, y0 + 0.03, x1 - x0 - 0.06, y1 - y0 - 0.06);
  // Two guard rails running along the base (dark outline under bright metal).
  for (const [off, wdt, color] of [
    [0.15, 0.11, '#565e66'], [0.15, 0.07, '#d3dae1'],
    [0.31, 0.09, '#565e66'], [0.31, 0.055, '#b9c2cb'],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wdt;
    ctx.strokeRect(b.x - off, b.y - off, b.w + 2 * off, b.h + 2 * off);
  }
  // Posts on the wall centreline, evenly spaced at roughly 2 m, corners bigger.
  const mid = t / 2;
  const post = (x, y, size) => {
    ctx.fillStyle = '#5b636c';
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
    ctx.strokeStyle = '#2f353b';
    ctx.lineWidth = 0.035;
    ctx.strokeRect(x - size / 2, y - size / 2, size, size);
    ctx.fillStyle = '#98a2ab';
    ctx.fillRect(x - size / 2, y - size / 2, size, size * 0.32);
  };
  const nx = Math.max(1, Math.round(b.w / 2)), ny = Math.max(1, Math.round(b.h / 2));
  for (let i = 1; i < nx; i++) {
    const x = b.x + (b.w * i) / nx;
    post(x, b.y - mid, 0.18);
    post(x, b.y + b.h + mid, 0.18);
  }
  for (let i = 1; i < ny; i++) {
    const y = b.y + (b.h * i) / ny;
    post(b.x - mid, y, 0.18);
    post(b.x + b.w + mid, y, 0.18);
  }
  for (const [x, y] of [[b.x - mid, b.y - mid], [b.x + b.w + mid, b.y - mid],
                        [b.x - mid, b.y + b.h + mid], [b.x + b.w + mid, b.y + b.h + mid]]) {
    post(x, y, 0.26);
  }
}

// ---------------------------------------------------------------- obstacles

function drawObstacle(ctx, o, broken) {
  switch (o.type) {
    case 'car':
      drawCar(ctx, { x: o.x, y: o.y, angle: o.angle, length: o.w, width: o.h, color: o.color, broken });
      break;
    case 'curb':
      withRect(ctx, o, (hw, hh) => {
        ctx.fillStyle = '#cfcac0';
        ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
        ctx.strokeStyle = '#8f8a80';
        ctx.lineWidth = 0.04;
        ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
      });
      break;
    case 'wall': {
      const color = safeColor(o.color, '#7a7d82');
      withRect(ctx, o, (hw, hh) => {
        ctx.fillStyle = color;
        ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
        ctx.strokeStyle = shade(color, 0.35);
        ctx.lineWidth = 0.06;
        ctx.strokeRect(-hw + 0.03, -hh + 0.03, hw * 2 - 0.06, hh * 2 - 0.06);
      });
      break;
    }
    case 'island':
      withRect(ctx, o, (hw, hh) => {
        roundRectPath(ctx, -hw, -hh, hw * 2, hh * 2, 0.6);
        ctx.fillStyle = '#cfcac0';
        ctx.fill();
        roundRectPath(ctx, -hw + 0.2, -hh + 0.2, hw * 2 - 0.4, hh * 2 - 0.4, 0.45);
        ctx.fillStyle = '#5f8a43';
        ctx.fill();
      });
      break;
    case 'hedge': {
      const color = safeColor(o.color, '#2f5d27');
      withRect(ctx, o, (hw, hh) => {
        roundRectPath(ctx, -hw, -hh, hw * 2, hh * 2, 0.5);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = shade(color, 0.15);
        ctx.lineWidth = 0.3;
        ctx.stroke();
      });
      break;
    }
    case 'cone': {
      const color = safeColor(o.color, '#e65100');
      withRect(ctx, o, (hw, hh) => {
        const r = Math.min(hw, hh);
        // shadow + square base
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        roundRectPath(ctx, -hw + 0.03, -hh + 0.04, hw * 2, hh * 2, r * 0.25);
        ctx.fill();
        roundRectPath(ctx, -hw, -hh, hw * 2, hh * 2, r * 0.25);
        ctx.fillStyle = shade(color, -0.32);
        ctx.fill();
        ctx.strokeStyle = shade(color, -0.55);
        ctx.lineWidth = 0.03;
        ctx.stroke();
        // cone body, white reflective band, tip (concentric from above)
        const disc = (rad, fill) => {
          ctx.fillStyle = fill;
          ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
        };
        disc(r * 0.8, color);
        ctx.strokeStyle = shade(color, -0.4);
        ctx.lineWidth = 0.025;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.stroke();
        disc(r * 0.6, '#f5f5f5');
        disc(r * 0.4, color);
        disc(r * 0.17, shade(color, 0.3));
        ctx.strokeStyle = shade(color, -0.35);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2); ctx.stroke();
      });
      break;
    }
    case 'barrier': {
      const color = safeColor(o.color, '#c62828');
      withRect(ctx, o, (hw, hh) => {
        // shadow
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        roundRectPath(ctx, -hw + 0.04, -hh + 0.05, hw * 2, hh * 2, 0.05);
        ctx.fill();
        // feet at both ends, sticking out either side of the board
        const footW = Math.min(0.22, hw * 0.6);
        const footX = Math.max(0, hw - footW / 2 - 0.12);
        ctx.fillStyle = '#37474f';
        for (const s of [-1, 1]) {
          roundRectPath(ctx, s * footX - footW / 2, -hh - 0.07, footW, hh * 2 + 0.14, 0.04);
          ctx.fill();
        }
        // board: white with diagonal stripes clipped inside it
        ctx.save();
        roundRectPath(ctx, -hw, -hh, hw * 2, hh * 2, 0.05);
        ctx.clip();
        ctx.fillStyle = '#f5f5f5';
        ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
        ctx.fillStyle = color;
        const stripe = 0.28, lean = hh * 2;
        for (let x = -hw - lean; x < hw; x += stripe * 2) {
          ctx.beginPath();
          ctx.moveTo(x, hh);
          ctx.lineTo(x + stripe, hh);
          ctx.lineTo(x + stripe + lean, -hh);
          ctx.lineTo(x + lean, -hh);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        roundRectPath(ctx, -hw, -hh, hw * 2, hh * 2, 0.05);
        ctx.strokeStyle = shade(color, -0.55);
        ctx.lineWidth = 0.04;
        ctx.stroke();
      });
      break;
    }
    case 'post':
      withRect(ctx, o, (hw, hh) => {
        ctx.fillStyle = '#ffca28';
        ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 0.08;
        ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
        ctx.beginPath(); ctx.moveTo(-hw, -hh); ctx.lineTo(hw, hh); ctx.stroke();
      });
      break;
    default:
      break; // 'bound' – invisible
  }
}

/** brokenLights: optional Map obstacle index → Set of broken light ids. */
export function drawObstacles(ctx, scenario, brokenLights = null) {
  scenario.obstacles.forEach((o, i) => drawObstacle(ctx, o, brokenLights?.get(i)));
}

/** Scratches and a small dent where a parked car was bumped (clipped to its body). */
export function drawScars(ctx, scenario, scars) {
  for (const sc of scars) {
    const o = scenario.obstacles[sc.index];
    if (o) drawScar(ctx, o, sc);
  }
}

/** One scar in the frame of a car-shaped rect { x, y, angle, w, h } (clipped to it). */
export function drawScar(ctx, o, sc) {
  {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle || 0);
    ctx.beginPath();
    ctx.rect(-o.w / 2, -o.h / 2, o.w, o.h);
    ctx.clip();
    ctx.translate(sc.lx, sc.ly);
    ctx.rotate(sc.along);
    const L = sc.size;
    // dent / scuffed paint
    ctx.fillStyle = 'rgba(20,20,20,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.5, L * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.03;
    ctx.stroke();
    // scratches: light (bare metal) and dark (paint transfer) strokes along the panel
    let r = sc.seed;
    const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const off = (rnd() - 0.5) * L * 0.5;
      const len = L * (0.4 + rnd() * 0.6);
      const x0 = (rnd() - 0.5) * L * 0.4 - len / 2;
      const tilt = (rnd() - 0.5) * 0.25;
      ctx.strokeStyle = i % 2 ? 'rgba(240,240,240,0.95)' : 'rgba(15,15,15,0.85)';
      ctx.lineWidth = 0.045 + rnd() * 0.035;
      ctx.beginPath();
      ctx.moveTo(x0, off);
      ctx.lineTo(x0 + len, off + len * tilt);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- car

// ---------------------------------------------------------------- car sprites
//
// Photorealistic top-down sprites (AI-generated, transparent WebP in
// assets/cars/<vehicle-id>.webp, nose pointing up). drawCar uses the sprite
// when it has loaded and falls back to the vector drawing below otherwise
// (still loading, load failed, or no DOM — e.g. node tests).
// The sprite bounding box includes the mirrors; the body itself is a
// measured fraction of the image width (each vehicle's spriteBodyFrac in
// car.js), so the image is drawn a little wider than the collision width
// and exactly as long as the car — the drawn body then matches the
// collision width instead of sitting a few cm inside it.

export const SPRITE_BODY_FRAC = 0.87; // fallback if a vehicle has no measurement
export function carSpriteUrl(id) { return `assets/cars/${id}.webp`; }

const spriteCache = new Map(); // id -> { img, ready, failed, plain, tinted: Map }
const spriteListeners = new Set();
let spriteVer = 0;
/** Bumped every time a sprite finishes loading (static-layer cache key). */
export function spriteVersion() { return spriteVer; }
/** cb(id) after each sprite load; returns an unsubscribe function. */
export function onCarSpriteLoad(cb) { spriteListeners.add(cb); return () => spriteListeners.delete(cb); }

/** Start loading a vehicle's sprite (no-op if already loading/loaded). */
export function preloadCarSprite(id) {
  if (typeof Image === 'undefined' || !getVehicle(id)) return null;
  let e = spriteCache.get(id);
  if (e) return e;
  e = { img: new Image(), ready: false, failed: false, plain: null, tinted: new Map() };
  spriteCache.set(id, e);
  e.img.onload = () => {
    e.ready = true;
    spriteVer++;
    for (const cb of spriteListeners) { try { cb(id); } catch { /* listener's problem */ } }
  };
  e.img.onerror = () => { e.failed = true; };
  e.img.src = carSpriteUrl(id);
  return e;
}

/**
 * Is vehicle `id`'s sprite loaded (i.e. what drawCar will actually paint)?
 * Collision uses the silhouette polygon only then; before that the vector
 * fallback is drawn and the chamfered octagon matches it better.
 */
export function isCarSpriteReady(id) {
  return !!spriteCache.get(id)?.ready;
}

/** Test hook: pretend a sprite has loaded (node has no Image). */
export function setCarSpriteReadyForTest(id, ready = true) {
  let e = spriteCache.get(id);
  if (!e) {
    e = { img: null, ready: false, failed: false, plain: null, tinted: new Map() };
    spriteCache.set(id, e);
  }
  e.ready = ready;
}

/** Nearest selectable vehicle by size (for parked cars, which have no model). */
export function nearestVehicleId(length, width) {
  let best = VEHICLES[0], bestScore = Infinity;
  for (const v of VEHICLES) {
    const score = Math.abs(v.length - length) + Math.abs(v.width - width);
    if (score < bestScore) { bestScore = score; best = v; }
  }
  return best.id;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Sprite recolored to `color` (multiply over the white paint, alpha kept). */
function tintedSprite(img, color) {
  const c = makeCanvas(img.naturalWidth, img.naturalHeight);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = shade(color, 0.18); // sprites aren't pure white; lift a touch
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(img, 0, 0);
  return c;
}

/**
 * Sprite (or tinted sprite) pre-composited with a soft drop shadow, so the
 * per-frame draw is a single drawImage (no shadowBlur). Returns
 * { canvas, padX, padY } with pads as fractions of the sprite size.
 */
function shadowedSprite(src) {
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const pad = Math.round(w * 0.09);
  const c = makeCanvas(w + pad * 2, h + pad * 2);
  const x = c.getContext('2d');
  // Silhouette for the shadow.
  const sil = makeCanvas(w, h);
  const sx = sil.getContext('2d');
  sx.drawImage(src, 0, 0);
  sx.globalCompositeOperation = 'source-in';
  sx.fillStyle = 'rgba(0,0,0,0.38)';
  sx.fillRect(0, 0, w, h);
  x.save();
  if ('filter' in x) x.filter = `blur(${Math.max(4, Math.round(w * 0.022))}px)`;
  x.drawImage(sil, pad + w * 0.02, pad + h * 0.012);
  x.restore();
  x.drawImage(src, pad, pad);
  return { canvas: c, padX: pad / w, padY: pad / h };
}

function spriteFor(id, color) {
  const e = preloadCarSprite(id);
  if (!e || !e.ready || typeof document === 'undefined') return null;
  const wantTint = color && /^#[0-9a-fA-F]{6}$/.test(color)
    && color.toLowerCase() !== '#f4f5f7' && color.toLowerCase() !== '#ffffff';
  if (!wantTint) {
    if (!e.plain) e.plain = shadowedSprite(e.img);
    return e.plain;
  }
  const key = color.toLowerCase();
  if (!e.tinted.has(key)) e.tinted.set(key, shadowedSprite(tintedSprite(e.img, key)));
  return e.tinted.get(key);
}

/** Draw the sprite car; returns false when the sprite isn't usable yet. */
function drawSpriteCar(ctx, o, l, w) {
  const id = o.vehicle ? o.vehicle.id : nearestVehicleId(l, w);
  const spr = spriteFor(id, o.vehicle ? null : o.color);
  if (!spr) return false;
  const hl = l / 2, hw = w / 2;
  const frac = getVehicle(id)?.spriteBodyFrac || SPRITE_BODY_FRAC;
  // Shared with the collision silhouette (car.js) so they cannot drift.
  const { drawW, drawL } = spriteDrawSize(l, w, frac);
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.angle);
  // Sprite nose points up (-y in image space); rotate so it points along +x.
  ctx.save();
  ctx.rotate(Math.PI / 2);
  const totalW = drawW * (1 + 2 * spr.padX), totalL = drawL * (1 + 2 * spr.padY);
  ctx.drawImage(spr.canvas, -totalW / 2, -totalL / 2, totalW, totalL);
  ctx.restore();
  // Brake / reverse / broken-lamp cues over the sprite's own lamps.
  const broken = o.broken || NO_BROKEN;
  const lamp = (x, y, fill, r = 0.13) => {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.55, r, 0, 0, Math.PI * 2); ctx.fill();
  };
  for (const s of [-1, 1]) {
    if (o.brake && !broken.has(s < 0 ? 'RL' : 'RR')) lamp(-hl + 0.06, s * (hw - 0.28), 'rgba(255,45,45,0.85)');
    if (o.reverse && !broken.has(s < 0 ? 'RL' : 'RR')) lamp(-hl + 0.06, s * (hw - 0.28), 'rgba(255,255,255,0.9)', 0.10);
    if (broken.has(s < 0 ? 'FL' : 'FR')) lamp(hl - 0.14, s * (hw - 0.28), 'rgba(25,25,28,0.75)');
    if (broken.has(s < 0 ? 'RL' : 'RR')) lamp(-hl + 0.06, s * (hw - 0.28), 'rgba(25,25,28,0.75)');
  }
  ctx.restore();
  return true;
}


const NO_BROKEN = new Set();

/** Light centres in a car's body frame (x forward, y right): FL/FR head lights, RL/RR tail lights. */
export function lightPositions(length, width) {
  const hl = length / 2, hw = width / 2;
  return {
    FL: [hl - 0.17, -(hw - 0.3)], FR: [hl - 0.17, hw - 0.3],
    RL: [-hl + 0.08, -(hw - 0.3)], RR: [-hl + 0.08, hw - 0.3],
  };
}

/**
 * Draw a top-down car centred on (x, y), nose pointing along `angle`.
 * opts: length, width, color, steer (front-wheel angle), brake, reverse,
 * vehicle (a VEHICLES entry — drawn with that car's own styling: outline,
 * glasshouse, sunroof, grille, lamp shapes and details modelled on the
 * reference car). Without `vehicle`, a generic hatchback scaled to
 * length/width (parked cars), exactly as before.
 */
// Legacy proportions for parked cars (unchanged from the original drawing).
const LEGACY_STYLE = {
  cabR: -0.74, cabF: 0.44, roofR: -0.55, roofF: 0.12, rearCorner: 0.25, nose: 0.75,
  frontW: 1, rearW: 1, noseTip: 0.46, glassIn: 0.13, roofIn: 0.24, sunroof: 'none',
  head: 'legacy', tail: 'legacy', grille: 'none', mirror: 'std', fin: false,
  exhaust: 'none', crease: 0, arch: 0, spokes: 0,
};

export function drawCar(ctx, o) {
  const v0 = o.vehicle || null;
  const base0 = v0 || getVehicle(DEFAULT_VEHICLE_ID);
  const l0 = o.length || base0.length, w0 = o.width || base0.width;
  if (drawSpriteCar(ctx, o, l0, w0)) return;
  drawCarVector(ctx, o);
}

function drawCarVector(ctx, o) {
  const v = o.vehicle || null;
  const base = v || getVehicle(DEFAULT_VEHICLE_ID);
  const st = v ? { ...LEGACY_STYLE, ...v.style } : LEGACY_STYLE;
  const l = o.length || base.length, w = o.width || base.width;
  const hl = l / 2, hw = w / 2;
  const k = v ? 1 : l / base.length;
  const color = o.color || '#f4f5f7';
  const steer = o.steer || 0;
  const rearX = -hl + base.rearOverhang * k;
  const frontX = rearX + base.wheelbase * k;

  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.angle);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRectPath(ctx, -hl + 0.06, -hw + 0.12, l, w, 0.35);
  ctx.fill();

  // Tyres (under the body, a little outboard so steered front wheels show),
  // with a hint of rim spokes on the outboard face for styled cars.
  const ty = hw - 0.07;
  const tire = (x, y, a) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = '#151515';
    roundRectPath(ctx, -base.tireLen * k / 2, -base.tireWid * k / 2, base.tireLen * k, base.tireWid * k, 0.06);
    ctx.fill();
    ctx.strokeStyle = '#4a4a4a';
    ctx.lineWidth = 0.025;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 0.11 * k, -base.tireWid * k / 2 + 0.02);
      ctx.lineTo(i * 0.11 * k, base.tireWid * k / 2 - 0.02);
      ctx.stroke();
    }
    if (st.spokes) {
      const s = Math.sign(y) || 1;
      ctx.strokeStyle = '#c8ccd2';
      ctx.lineWidth = 0.03;
      const n = st.spokes;
      for (let i = 0; i < n; i++) {
        const a2 = (i / n) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a2) * base.tireLen * 0.32 * k, s * base.tireWid * k / 2);
        ctx.lineTo(Math.cos(a2) * base.tireLen * 0.32 * k, s * base.tireWid * k / 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  };
  tire(rearX, -ty, 0);
  tire(rearX, ty, 0);
  tire(frontX, -ty, steer);
  tire(frontX, ty, steer);

  // Body outline: rear/front taper and nose shape per car. The widest point
  // (the collision width) is at the wheel arches; ends tuck in from there.
  const rc = st.rearCorner, nose = st.nose;
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-hl + rc, -hw * st.rearW);
    ctx.quadraticCurveTo(rearX, -hw * (0.99 + 0.01 * st.arch), frontX - 0.2, -hw);
    ctx.lineTo(hl - nose, -hw * st.frontW);
    ctx.quadraticCurveTo(hl - 0.10, -hw * st.frontW, hl - 0.02, -hw * st.noseTip);
    ctx.quadraticCurveTo(hl + 0.03, 0, hl - 0.02, hw * st.noseTip);
    ctx.quadraticCurveTo(hl - 0.10, hw * st.frontW, hl - nose, hw * st.frontW);
    ctx.lineTo(frontX - 0.2, hw);
    ctx.quadraticCurveTo(rearX, hw * (0.99 + 0.01 * st.arch), -hl + rc, hw * st.rearW);
    ctx.quadraticCurveTo(-hl, hw * st.rearW, -hl, hw * st.rearW - rc);
    ctx.lineTo(-hl, -hw * st.rearW + rc);
    ctx.quadraticCurveTo(-hl, -hw * st.rearW, -hl + rc, -hw * st.rearW);
    ctx.closePath();
  };
  bodyPath();
  const g = ctx.createLinearGradient(0, -hw, 0, hw);
  g.addColorStop(0, shade(color, -0.18));
  g.addColorStop(0.25, color);
  g.addColorStop(0.75, color);
  g.addColorStop(1, shade(color, -0.18));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = shade(color, -0.45);
  ctx.lineWidth = 0.035;
  ctx.stroke();

  // Wheel-arch lips (SUVs and MINI have pronounced dark arches).
  if (st.arch > 0) {
    ctx.strokeStyle = `rgba(30,32,36,${0.35 + 0.45 * st.arch})`;
    ctx.lineWidth = 0.05 + 0.05 * st.arch;
    for (const wx of [rearX, frontX]) {
      for (const s of [-1, 1]) {
        const r = base.tireLen * 0.60;
        ctx.beginPath();
        ctx.moveTo(wx - r, s * (hw - 0.015));
        ctx.quadraticCurveTo(wx, s * (hw - 0.13), wx + r, s * (hw - 0.015));
        ctx.stroke();
      }
    }
  }

  // MINI bonnet stripes.
  if (st.stripes) {
    ctx.fillStyle = 'rgba(35,38,44,0.85)';
    for (const s of [-1, 1]) ctx.fillRect(hl * st.cabF + 0.08, s * 0.27 - 0.085, hl - hl * st.cabF - 0.30, 0.17);
  }

  // Mirrors (round on the MINI, bigger on SUVs/MPV).
  const cabF = hl * st.cabF, cabR = hl * st.cabR;
  ctx.fillStyle = st.mirror === 'round' ? '#2c2f36' : color;
  ctx.strokeStyle = shade(color, -0.45);
  ctx.lineWidth = 0.025;
  for (const s of [-1, 1]) {
    if (st.mirror === 'round') {
      ctx.beginPath();
      ctx.ellipse(cabF - 0.10, s * (hw + 0.02), 0.10, 0.12, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else {
      const mw = st.mirror === 'suv' ? 0.22 : 0.18;
      roundRectPath(ctx, cabF - 0.20, s > 0 ? hw - 0.02 : -hw - mw + 0.02, 0.17, mw, 0.05);
      ctx.fill(); ctx.stroke();
    }
  }

  // Glass house
  const gi = st.glassIn;
  ctx.fillStyle = '#1d2733';
  ctx.beginPath();
  ctx.moveTo(cabR + 0.15, -hw + gi);
  ctx.lineTo(cabF - 0.10, -hw + gi + 0.04);
  ctx.quadraticCurveTo(cabF + 0.10, 0, cabF - 0.10, hw - gi - 0.04);
  ctx.lineTo(cabR + 0.15, hw - gi);
  ctx.quadraticCurveTo(cabR - 0.05, 0, cabR + 0.15, -hw + gi);
  ctx.closePath();
  ctx.fill();

  // Roof (dark contrast roof on the MINI), sunroof / panoramic / dual panels.
  const roofR = hl * st.roofR, roofF = hl * st.roofF, ri = st.roofIn;
  if (st.roofDark) {
    ctx.fillStyle = '#434953';
  } else {
    const rg = ctx.createLinearGradient(0, -hw, 0, hw);
    rg.addColorStop(0, shade(color, -0.1));
    rg.addColorStop(0.5, shade(color, 0.08));
    rg.addColorStop(1, shade(color, -0.1));
    ctx.fillStyle = rg;
  }
  roundRectPath(ctx, roofR, -hw + ri, roofF - roofR, w - 2 * ri, 0.18);
  ctx.fill();
  if (st.sunroof !== 'none') {
    ctx.fillStyle = '#141c26';
    const sw = w - 2 * ri - 0.10;
    if (st.sunroof === 'small') {
      roundRectPath(ctx, roofF - 0.92, -sw / 2, 0.80, sw, 0.08); ctx.fill();
    } else if (st.sunroof === 'pano') {
      roundRectPath(ctx, roofR + 0.10, -sw / 2, (roofF - roofR) - 0.24, sw, 0.10); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      ctx.moveTo((roofR + roofF) / 2, -sw / 2); ctx.lineTo((roofR + roofF) / 2, sw / 2);
      ctx.stroke();
    } else if (st.sunroof === 'dual') {
      // LM: two separate roof panels (front + rear lounge).
      roundRectPath(ctx, roofF - 0.95, -sw / 2, 0.80, sw, 0.08); ctx.fill();
      roundRectPath(ctx, roofR + 0.35, -sw / 2, 0.95, sw, 0.08); ctx.fill();
    }
  }
  // Roof rails (SUVs).
  if (st.rails) {
    ctx.strokeStyle = 'rgba(70,76,84,0.9)';
    ctx.lineWidth = 0.055;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(roofR + 0.12, s * (hw - ri + 0.02));
      ctx.lineTo(roofF - 0.05, s * (hw - ri + 0.02));
      ctx.stroke();
    }
  }
  // Shark-fin aerial.
  if (st.fin) {
    ctx.fillStyle = shade(color, -0.25);
    ctx.beginPath();
    ctx.moveTo(roofR + 0.05, -0.05); ctx.lineTo(roofR + 0.32, 0); ctx.lineTo(roofR + 0.05, 0.05);
    ctx.closePath(); ctx.fill();
  }

  // Glass reflection
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(roofF + 0.18, -hw + 0.35); ctx.lineTo(cabF - 0.12, -hw + 0.55);
  ctx.stroke();

  // Bonnet creases
  ctx.strokeStyle = shade(color, -0.25);
  ctx.lineWidth = 0.02;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cabF + 0.05, s * (hw - 0.4));
    ctx.quadraticCurveTo(hl - nose * 0.65, s * (hw - 0.35), hl - 0.25, s * (hw - 0.3));
    ctx.stroke();
  }

  // Waistline crease + door handles + chrome window line (Maybach).
  if (st.crease > 0) {
    ctx.strokeStyle = shade(color, -0.28);
    ctx.lineWidth = 0.022;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(frontX + 0.25, s * (hw - 0.06));
      ctx.quadraticCurveTo((frontX + rearX) / 2, s * (hw - 0.06 - 0.10 * st.crease), rearX - 0.35, s * (hw - 0.10));
      ctx.stroke();
      // handles: front + rear door (rear door sits further back on long cars)
      ctx.strokeStyle = shade(color, -0.4);
      ctx.lineWidth = 0.045;
      for (const hx of [cabF - 0.55, cabR + 0.75]) {
        ctx.beginPath();
        ctx.moveTo(hx, s * (hw - 0.09)); ctx.lineTo(hx + 0.22, s * (hw - 0.09));
        ctx.stroke();
      }
      ctx.strokeStyle = shade(color, -0.28);
      ctx.lineWidth = 0.022;
    }
  }
  if (st.chromeLine) {
    ctx.strokeStyle = 'rgba(200,205,212,0.95)';
    ctx.lineWidth = 0.035;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cabF - 0.05, s * (hw - gi - 0.03));
      ctx.lineTo(cabR + 0.35, s * (hw - gi - 0.03));
      ctx.stroke();
    }
  }
  // LM sliding-door rail along the rear flank.
  if (st.slidingRail) {
    ctx.strokeStyle = 'rgba(40,44,50,0.8)';
    ctx.lineWidth = 0.035;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-0.1, s * (hw - 0.05));
      ctx.lineTo(-hl + 0.45, s * (hw - 0.05));
      ctx.stroke();
    }
  }

  drawGrille(ctx, st.grille, hl, hw);
  drawLamps(ctx, o, st, hl, hw);

  // Exhaust tips.
  if (st.exhaust !== 'none' && st.exhaust !== 'hidden') {
    ctx.fillStyle = '#3a3e44';
    const tips = st.exhaust === 'dual' ? [-hw + 0.28, hw - 0.28]
      : st.exhaust === 'center' ? [-0.09, 0.09] : [hw - 0.28];
    for (const ty2 of tips) ctx.fillRect(-hl - 0.03, ty2 - 0.055, 0.09, 0.11);
  }

  ctx.restore();
}

/** Front grille / nose panel hint, per reference car. Drawn at the nose tip. */
function drawGrille(ctx, kind, hl, hw) {
  if (!kind || kind === 'none') return;
  const x = hl - 0.03;
  ctx.save();
  ctx.fillStyle = '#22262d';
  ctx.strokeStyle = 'rgba(190,196,204,0.9)';
  ctx.lineWidth = 0.025;
  const panel = (halfW, depth = 0.16) => {
    ctx.beginPath();
    ctx.moveTo(x - depth, -halfW);
    ctx.quadraticCurveTo(x + 0.06, 0, x - depth, halfW);
    ctx.quadraticCurveTo(x - depth - 0.05, 0, x - depth, -halfW);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  if (kind === 'kidney' || kind === 'kidneyBig') {
    // BMW twin kidneys (bigger on the X5), with vertical slats.
    const kw = kind === 'kidneyBig' ? 0.30 : 0.24, kd = kind === 'kidneyBig' ? 0.24 : 0.19;
    for (const s of [-1, 1]) {
      roundRectPath(ctx, x - kd, s > 0 ? 0.035 : -kw - 0.035, kd, kw, 0.07);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,196,204,0.55)';
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x - kd + (kd * i) / 4, s > 0 ? 0.06 : -kw - 0.01);
        ctx.lineTo(x - kd + (kd * i) / 4, s > 0 ? kw + 0.01 : -0.06);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(190,196,204,0.9)';
    }
  } else if (kind === 'spindle') {
    panel(0.54, 0.30); // LM huge spindle grille
    ctx.strokeStyle = 'rgba(190,196,204,0.6)';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(x - 0.24, i * 0.18); ctx.lineTo(x - 0.02, i * 0.10); ctx.stroke();
    }
  } else if (kind === 'maybach') {
    panel(0.42, 0.26);
    ctx.strokeStyle = 'rgba(210,215,222,0.95)'; // fine vertical chrome slats
    ctx.lineWidth = 0.02;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(x - 0.26, i * 0.085); ctx.lineTo(x - 0.03, i * 0.085); ctx.stroke();
    }
  } else if (kind === 'volvo') {
    panel(0.40, 0.22);
    ctx.strokeStyle = 'rgba(210,215,222,0.95)'; // diagonal slash
    ctx.lineWidth = 0.045;
    ctx.beginPath(); ctx.moveTo(x - 0.20, -0.30); ctx.lineTo(x - 0.04, 0.30); ctx.stroke();
  } else if (kind === 'vmotion') {
    panel(0.44, 0.24);
    ctx.strokeStyle = 'rgba(210,215,222,0.95)'; // Nissan V-motion chrome V
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.moveTo(x - 0.24, -0.38); ctx.lineTo(x - 0.02, 0); ctx.lineTo(x - 0.24, 0.38);
    ctx.stroke();
  } else if (kind === 'gls') {
    panel(0.46, 0.24);
    ctx.strokeStyle = 'rgba(210,215,222,0.9)'; // two horizontal louvres
    ctx.lineWidth = 0.05;
    for (const dy of [-0.16, 0.16]) {
      ctx.beginPath(); ctx.moveTo(x - 0.24, dy); ctx.lineTo(x - 0.02, dy); ctx.stroke();
    }
  } else if (kind === 'mini') {
    panel(0.36, 0.20);
  } else { // trapezoid (default hatch)
    panel(0.38, 0.21);
  }
  ctx.restore();
}

/** Head/tail lamp shapes per reference car, with broken/brake/reverse states. */
function drawLamps(ctx, o, st, hl, hw) {
  const broken = o.broken || NO_BROKEN;
  const crack = (x, y, r) => {
    ctx.strokeStyle = 'rgba(210,210,210,0.75)';
    ctx.lineWidth = 0.018;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r * 1.6); ctx.lineTo(x + r * 0.2, y - r * 0.2); ctx.lineTo(x - r * 0.4, y + r * 0.6);
    ctx.lineTo(x + r * 0.5, y + r * 1.6);
    ctx.moveTo(x + r * 0.2, y - r * 0.2); ctx.lineTo(x + r, y - r * 0.5);
    ctx.stroke();
  };
  const headFill = (isBroken) => (isBroken ? '#2f3133' : '#fff3cf');
  const tailFill = (isBroken) => (isBroken ? '#3a2222' : o.brake ? '#ff3b3b' : '#a51d1d');

  // ---- head lights
  for (const s of [-1, 1]) {
    const isBroken = broken.has(s < 0 ? 'FL' : 'FR');
    const lx = hl - 0.20, ly = s * (hw - 0.30);
    ctx.fillStyle = headFill(isBroken);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 0.02;
    switch (st.head) {
      case 'round': { // MINI big round lamps with chrome ring
        ctx.beginPath(); ctx.arc(hl - 0.24, s * (hw - 0.34), 0.20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (!isBroken) {
          ctx.strokeStyle = 'rgba(210,215,222,0.95)'; ctx.lineWidth = 0.045;
          ctx.beginPath(); ctx.arc(hl - 0.24, s * (hw - 0.34), 0.155, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#dfe6ee';
          ctx.beginPath(); ctx.arc(hl - 0.24, s * (hw - 0.34), 0.07, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'thor': { // Volvo Thor's-hammer DRL: horizontal bar + vertical drop
        ctx.beginPath();
        ctx.moveTo(hl - 0.34, s * (hw - 0.52));
        ctx.lineTo(hl - 0.10, s * (hw - 0.40));
        ctx.lineTo(hl - 0.10, s * (hw - 0.20));
        ctx.lineTo(hl - 0.20, s * (hw - 0.20));
        ctx.lineTo(hl - 0.20, s * (hw - 0.34));
        ctx.lineTo(hl - 0.34, s * (hw - 0.42));
        ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }
      case 'angel': { // BMW twin corona rings in a swept housing
        ctx.beginPath();
        ctx.ellipse(lx - 0.07, ly, 0.13, 0.25, s * 0.30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (!isBroken) {
          ctx.strokeStyle = 'rgba(180,220,255,0.95)'; ctx.lineWidth = 0.035;
          for (const dy of [-0.11, 0.11]) {
            ctx.beginPath(); ctx.arc(lx - 0.07, ly + s * dy, 0.070, 0, Math.PI * 2); ctx.stroke();
          }
        }
        break;
      }
      case 'triangle': { // Maybach/S-class triangular lamp with brow
        ctx.beginPath();
        ctx.moveTo(hl - 0.40, s * (hw - 0.52));
        ctx.lineTo(hl - 0.10, s * (hw - 0.40));
        ctx.lineTo(hl - 0.18, s * (hw - 0.16));
        ctx.lineTo(hl - 0.33, s * (hw - 0.30));
        ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }
      case 'doublebar': { // GLS twin horizontal DRL bars
        for (const dx of [0, -0.13]) {
          roundRectPath(ctx, hl - 0.22 + dx, s > 0 ? hw - 0.56 : -hw + 0.16, 0.09, 0.40, 0.04);
          ctx.fill(); ctx.stroke();
        }
        break;
      }
      case 'split': { // LM split lamps: upper DRL blade + lower cluster
        roundRectPath(ctx, hl - 0.30, s > 0 ? hw - 0.58 : -hw + 0.14, 0.08, 0.44, 0.035);
        ctx.fill(); ctx.stroke();
        roundRectPath(ctx, hl - 0.16, s > 0 ? hw - 0.52 : -hw + 0.20, 0.10, 0.32, 0.04);
        ctx.fill(); ctx.stroke();
        break;
      }
      case 'boomerang': { // Sylphy boomerang DRL sweeping back
        ctx.beginPath();
        ctx.moveTo(hl - 0.55, s * (hw - 0.10));
        ctx.quadraticCurveTo(hl - 0.18, s * (hw - 0.18), hl - 0.08, s * (hw - 0.42));
        ctx.lineTo(hl - 0.22, s * (hw - 0.50));
        ctx.quadraticCurveTo(hl - 0.30, s * (hw - 0.30), hl - 0.60, s * (hw - 0.24));
        ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }
      default: { // swept / legacy ellipse
        ctx.beginPath();
        ctx.ellipse(lx + 0.03, ly, 0.08, 0.20, s * 0.35, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
    }
    if (isBroken) crack(lx, ly, 0.07);
  }

  // ---- tail lights
  const bar = (x, halfW, thick = 0.11) => {
    ctx.fillRect(x, -halfW, thick, halfW * 2);
  };
  for (const s of [-1, 1]) {
    const isBroken = broken.has(s < 0 ? 'RL' : 'RR');
    ctx.fillStyle = tailFill(isBroken);
    const y0 = s > 0 ? hw - 0.52 : -hw + 0.10;
    switch (st.tail) {
      case 'mini': // upright rounded-rectangle lamps at the corners
        roundRectPath(ctx, -hl + 0.03, s > 0 ? hw - 0.46 : -hw + 0.08, 0.16, 0.38, 0.09);
        ctx.fill();
        if (!isBroken) {
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.03;
          ctx.beginPath();
          ctx.moveTo(-hl + 0.11, s * (hw - 0.27) - 0.10); ctx.lineTo(-hl + 0.11, s * (hw - 0.27) + 0.10);
          ctx.stroke();
        }
        break;
      case 'axe': // XC60 tall vertical blade wrapping the corner
        roundRectPath(ctx, -hl + 0.02, s > 0 ? hw - 0.48 : -hw + 0.06, 0.15, 0.42, 0.05);
        ctx.fill();
        ctx.fillRect(-hl + 0.02, s > 0 ? hw - 0.13 : -hw + 0.03, 0.60, 0.10);
        break;
      case 'cshape': // S60 C-shaped lamp
        ctx.beginPath();
        ctx.arc(-hl + 0.30, s * (hw - 0.32), 0.20, s > 0 ? Math.PI * 0.55 : Math.PI * 1.45,
          s > 0 ? Math.PI * 1.75 : Math.PI * 0.25, s < 0);
        ctx.lineWidth = 0.11; ctx.strokeStyle = tailFill(isBroken); ctx.stroke();
        break;
      case 'boomerang':
        ctx.beginPath();
        ctx.moveTo(-hl + 0.50, s * (hw - 0.08));
        ctx.quadraticCurveTo(-hl + 0.18, s * (hw - 0.13), -hl + 0.07, s * (hw - 0.40));
        ctx.lineTo(-hl + 0.18, s * (hw - 0.46));
        ctx.quadraticCurveTo(-hl + 0.26, s * (hw - 0.25), -hl + 0.54, s * (hw - 0.19));
        ctx.closePath(); ctx.fill();
        break;
      case 'bmwl': // 530Li slim L lamps
      case 'bmwx': // X5 wider 3D-look lamps
        roundRectPath(ctx, -hl + 0.03, y0, 0.13, st.tail === 'bmwx' ? 0.50 : 0.44, 0.05);
        ctx.fill();
        ctx.fillRect(-hl + 0.03, s > 0 ? hw - 0.16 : -hw + 0.08, 0.42, 0.08);
        break;
      case 'wrap': // Focus wrap-around lamps climbing the rear pillars
        roundRectPath(ctx, -hl + 0.02, y0, 0.13, 0.42, 0.05);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-hl + 0.06, s * (hw - 0.12));
        ctx.lineTo(-hl + 0.55, s * (hw - 0.10));
        ctx.lineTo(-hl + 0.55, s * (hw - 0.20));
        ctx.lineTo(-hl + 0.10, s * (hw - 0.24));
        ctx.closePath(); ctx.fill();
        break;
      default: // legacy block
        roundRectPath(ctx, -hl + 0.02, s > 0 ? hw - 0.50 : -hw + 0.10, 0.12, 0.40, 0.04);
        ctx.fill();
    }
    if (isBroken) crack(-hl + 0.08, s * (hw - 0.30), 0.08);
    if (!isBroken && o.brake && st.tail !== 'fullbar' && st.tail !== 'lmbar' && st.tail !== 'glsbar') {
      ctx.fillStyle = 'rgba(255,40,40,0.28)';
      ctx.beginPath();
      ctx.arc(-hl - 0.05, s * (hw - 0.30), 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    if (o.reverse && !isBroken) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-hl + 0.02, s * (hw - 0.62) - 0.06, 0.10, 0.12);
    }
  }
  // Full-width light bars (Maybach / LM / GLS), drawn once across the tail.
  if (st.tail === 'fullbar' || st.tail === 'lmbar' || st.tail === 'glsbar') {
    const anyBroken = broken.has('RL') && broken.has('RR');
    ctx.fillStyle = tailFill(anyBroken);
    bar(-hl + 0.03, hw - 0.14, st.tail === 'glsbar' ? 0.14 : 0.11);
    if (o.brake && !anyBroken) {
      ctx.fillStyle = 'rgba(255,40,40,0.25)';
      ctx.fillRect(-hl - 0.28, -hw + 0.14, 0.28, (hw - 0.14) * 2);
    }
  }
  if (o.reverse && !(broken.has('RL') && broken.has('RR'))) {
    const rg2 = ctx.createRadialGradient(-hl, 0, 0.1, -hl, 0, 1.6);
    rg2.addColorStop(0, 'rgba(255,255,240,0.22)');
    rg2.addColorStop(1, 'rgba(255,255,240,0)');
    ctx.fillStyle = rg2;
    ctx.beginPath();
    ctx.arc(-hl, 0, 1.6, Math.PI / 2, Math.PI * 1.5);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- targets / overlays

export function drawTargets(ctx, targets, status = {}, time = 0) {
  targets.forEach((t, i) => {
    const st = status.index === i ? status : null;
    withRect(ctx, t, (hw, hh) => {
      let fill = 'rgba(255,213,79,0.10)', stroke = '#ffd54f';
      if (st && st.inside && st.ok) { fill = 'rgba(102,187,106,0.35)'; stroke = '#66bb6a'; }
      else if (st && st.inside) { fill = 'rgba(255,167,38,0.22)'; stroke = '#ffa726'; }
      ctx.fillStyle = fill;
      ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.12;
      ctx.setLineDash([0.5, 0.3]);
      ctx.lineDashOffset = -time * 0.6;
      ctx.strokeRect(-hw + 0.06, -hh + 0.06, hw * 2 - 0.12, hh * 2 - 0.12);
      ctx.setLineDash([]);
    });
    // Required heading chevrons (if exactly one direction is allowed)
    if (t.headings.length === 1 && !t.label && !(st && st.inside)) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.headings[0]);
      ctx.strokeStyle = 'rgba(255,213,79,0.7)';
      ctx.lineWidth = 0.14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const dx of [-0.35, 0.25]) {
        ctx.beginPath();
        ctx.moveTo(dx - 0.3, -0.5); ctx.lineTo(dx + 0.15, 0); ctx.lineTo(dx - 0.3, 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (t.label) {
      drawText(ctx, t.label, t.x, t.y, 0.9, 'rgba(255,213,79,0.85)', 0);
    }
    if (st && st.progress > 0) {
      ctx.strokeStyle = '#66bb6a';
      ctx.lineWidth = 0.22;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * st.progress);
      ctx.stroke();
    }
  });
}

/** Stroke tyre paths. samples[i] = [FL, FR, RL, RR]; `wheels` picks which tyres to draw. */
export function drawPaths(ctx, samples, color, alpha, width, wheels = [0, 1, 2, 3]) {
  if (!samples || samples.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const w of wheels) {
    ctx.beginPath();
    samples.forEach((s, i) => (i ? ctx.lineTo(s[w][0], s[w][1]) : ctx.moveTo(s[w][0], s[w][1])));
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCrashMarkers(ctx, markers, time) {
  for (const m of markers) {
    const a = Math.max(0, Math.min(1, m.life));
    const pulse = 0.5 + 0.5 * Math.sin(time * 8);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(244,67,54,0.28)';
    ctx.beginPath(); ctx.arc(m.x, m.y, 0.45 + pulse * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f44336';
    ctx.lineWidth = 0.12;
    ctx.beginPath(); ctx.arc(m.x, m.y, 0.55 + pulse * 0.2, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.arc(m.x, m.y, 0.85 + pulse * 0.3, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export function sensorColor(d) {
  if (d < 0.3) return '#f44336';
  if (d < 0.6) return '#ff9800';
  if (d < 1.0) return '#ffeb3b';
  return '#8bc34a';
}

export const SENSOR_RANGE = 1.5;

/**
 * Parking-sensor step for a distance, shared by the visuals and the beeps:
 * 0 = out of range, 1 = slow (1.0–1.5 m), 2 = medium (0.6–1.0 m), 3 = fast (0.3–0.6 m), 4 = continuous (< 0.3 m).
 */
export function sensorLevel(d) {
  if (!(d < SENSOR_RANGE)) return 0;
  return d < 0.3 ? 4 : d < 0.6 ? 3 : d < 1.0 ? 2 : 1;
}
const ZONE_SPANS = [[-62, -22], [-19, 19], [22, 62]];

/** Sensor arcs around the car body (centre pose). sensors = {front:[l,c,r], rear:[l,c,r]} */
export function drawSensorArcs(ctx, body, sensors) {
  if (!sensors) return;
  const hl = CAR.length / 2;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.lineCap = 'butt';
  for (const [side, dir] of [['front', 1], ['rear', -1]]) {
    const cx = dir * (hl - 1.2);
    sensors[side].forEach((d, i) => {
      if (!(d < SENSOR_RANGE)) return;
      let [a0, a1] = ZONE_SPANS[i];
      a0 *= Math.PI / 180; a1 *= Math.PI / 180;
      if (dir < 0) { const t = a0; a0 = Math.PI - a1; a1 = Math.PI - t; }
      ctx.strokeStyle = sensorColor(d);
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 0.12;
      const bars = sensorLevel(d);
      for (let b = 0; b < bars; b++) {
        ctx.beginPath();
        ctx.arc(cx, 0, 1.55 + b * 0.18, a0, a1);
        ctx.stroke();
      }
    });
  }
  ctx.restore();
}

// ---------------------------------------------------------------- full static scene (thumbnails)

export function renderPreview(canvas, scenario, startBody) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || 320, H = canvas.clientHeight || 200;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  const cam = fitCamera(scenario.bounds, W, H);
  applyCamera(ctx, cam, W, H, dpr);
  drawGround(ctx, scenario);
  drawScenery(ctx, scenario, 'ground');
  drawTargets(ctx, scenario.targets);
  drawObstacles(ctx, scenario);
  drawCar(ctx, { ...startBody, color: '#f4f5f7', vehicle: currentVehicle() });
  drawScenery(ctx, scenario, 'top');
}
