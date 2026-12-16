#!/usr/bin/env python3
"""Extract collision silhouettes from the car sprites' alpha channel.

For each assets/cars/<vehicle-id>.webp this traces the outer alpha contour
(marching squares at alpha=40, the same threshold the cut-outs were keyed
with, sub-pixel interpolated), simplifies it with Douglas-Peucker in metre
space, and writes js/silhouettes.js: normalised image coordinates [u, v]
(u right, v down, both 0..1 over the image; the sprite nose points up, so
v=0 is the nose). The game maps a point to the car's local frame exactly
the way render.js draws the sprite:

    lx = (0.5 - v) * drawL          (x forward)
    ly = (u - 0.5) * drawW          (y right)
    drawL = car length, drawW = car width / spriteBodyFrac

so the collision polygon is the drawn silhouette, mirrors included.

Usage: python3 tools/extract-silhouettes.py [--preview PATH]
Also prints per-vehicle point counts and the max deviation (cm) between
the simplified polygon and the dense alpha contour, measured in metres at
the vehicle's real size. Vehicle dimensions/fracs are parsed from
js/car.js so there is a single source of truth.
"""
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ALPHA_THRESHOLD = 40
TARGET_MIN, TARGET_MAX = 40, 90


def vehicles():
    """Parse id/length/width/spriteBodyFrac for each vehicle from js/car.js."""
    src = (ROOT / 'js/car.js').read_text()
    out = []
    for m in re.finditer(
            r"\{ id: '(\w+)',.*?length: ([\d.]+), width: ([\d.]+),.*?"
            r"spriteBodyFrac: ([\d.]+),", src, re.S):
        out.append({'id': m.group(1), 'length': float(m.group(2)),
                    'width': float(m.group(3)), 'frac': float(m.group(4))})
    assert len(out) == 10, f'parsed {len(out)} vehicles from car.js'
    return out


def marching_squares(alpha, thr=ALPHA_THRESHOLD):
    """Outer iso-contour of alpha>thr as a closed loop of (x, y) pixel-centre
    coordinates (sub-pixel, linear interpolation along cell edges)."""
    a = np.pad(alpha.astype(np.float64), 1)  # zero border: contour always closes
    h, w = a.shape
    # Segment endpoints keyed by grid edge so segments can be chained.
    # Horizontal edge (x,y)-(x+1,y) -> ('h',x,y); vertical -> ('v',x,y).
    def interp(p, q, vp, vq):
        t = (thr - vp) / (vq - vp)
        return (p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]))

    segs = {}  # edge key -> list of (other edge key, point, other point)
    def add(k1, p1, k2, p2):
        segs.setdefault(k1, []).append((k2, p1, p2))
        segs.setdefault(k2, []).append((k1, p2, p1))

    # Corner order per cell: TL, TR, BR, BL. Edges: top, right, bottom, left.
    for y in range(h - 1):
        row_t, row_b = a[y], a[y + 1]
        for x in range(w - 1):
            tl, tr, br, bl = row_t[x], row_t[x + 1], row_b[x + 1], row_b[x]
            case = ((tl > thr) << 3) | ((tr > thr) << 2) | ((br > thr) << 1) | (bl > thr)
            if case in (0, 15):
                continue
            pts = {}
            if (tl > thr) != (tr > thr):
                pts['t'] = (('h', x, y), interp((x, y), (x + 1, y), tl, tr))
            if (tr > thr) != (br > thr):
                pts['r'] = (('v', x + 1, y), interp((x + 1, y), (x + 1, y + 1), tr, br))
            if (bl > thr) != (br > thr):
                pts['b'] = (('h', x, y + 1), interp((x, y + 1), (x + 1, y + 1), bl, br))
            if (tl > thr) != (bl > thr):
                pts['l'] = (('v', x, y), interp((x, y), (x, y + 1), tl, bl))
            keys = list(pts)
            if len(keys) == 2:
                (k1, p1), (k2, p2) = pts[keys[0]], pts[keys[1]]
                add(k1, p1, k2, p2)
            elif len(keys) == 4:  # saddle: pair by centre value
                centre_in = (tl + tr + br + bl) / 4 > thr
                pairs = [('t', 'l'), ('r', 'b')] if (case == 0b1010) == centre_in \
                    else [('t', 'r'), ('l', 'b')]
                for e1, e2 in pairs:
                    (k1, p1), (k2, p2) = pts[e1], pts[e2]
                    add(k1, p1, k2, p2)

    # Chain segments into loops; keep the longest (the outer silhouette).
    used = set()
    best = []
    for start in list(segs):
        for nxt, p_start, _ in segs[start]:
            if (start, nxt) in used:
                continue
            loop, prev, cur, cur_pt = [p_start], start, nxt, None
            used.add((start, nxt)); used.add((nxt, start))
            # point at `cur` end of first segment
            cur_pt = [q for (k, _, q) in segs[start] if k == nxt][0]
            while cur != start:
                loop.append(cur_pt)
                advanced = False
                for k2, p2, q2 in segs[cur]:
                    if k2 == prev or (cur, k2) in used:
                        continue
                    used.add((cur, k2)); used.add((k2, cur))
                    prev, cur, cur_pt = cur, k2, q2
                    advanced = True
                    break
                if not advanced:
                    break
            if len(loop) > len(best):
                best = loop
    # Undo the 1px pad.
    return [(x - 1, y - 1) for x, y in best]


def douglas_peucker(pts, eps):
    """Simplify an open chain (metre coords)."""
    if len(pts) <= 2:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        ax, ay = pts[i]; bx, by = pts[j]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy) or 1e-12
        worst, worst_d = -1, eps
        for k in range(i + 1, j):
            px, py = pts[k]
            d = abs((px - ax) * dy - (py - ay) * dx) / norm
            if d > worst_d:
                worst, worst_d = k, d
        if worst >= 0:
            keep[worst] = True
            stack += [(i, worst), (worst, j)]
    return [p for p, k in zip(pts, keep) if k]


def simplify_closed(pts, eps):
    """Douglas-Peucker for a closed loop: split at the farthest pair."""
    i0 = 0
    i1 = max(range(len(pts)),
             key=lambda i: (pts[i][0] - pts[i0][0]) ** 2 + (pts[i][1] - pts[i0][1]) ** 2)
    chain_a = pts[i0:i1 + 1]
    chain_b = pts[i1:] + pts[:i0 + 1]
    return douglas_peucker(chain_a, eps)[:-1] + douglas_peucker(chain_b, eps)[:-1]


def max_deviation(dense, poly):
    """Max distance (m) from any dense contour point to the polygon edges."""
    worst = 0.0
    segs = [(poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly))]
    for px, py in dense:
        best = min(
            _seg_dist(px, py, ax, ay, bx, by) for (ax, ay), (bx, by) in segs)
        worst = max(worst, best)
    return worst


def _seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def extract(veh):
    img = Image.open(ROOT / 'assets/cars' / f"{veh['id']}.webp").convert('RGBA')
    W, H = img.size
    alpha = np.asarray(img)[:, :, 3]
    contour = marching_squares(alpha)
    draw_l, draw_w = veh['length'], veh['width'] / veh['frac']
    # Normalised image coords, then metre coords in the car frame.
    norm = [((x + 0.5) / W, (y + 0.5) / H) for x, y in contour]
    metres = [((0.5 - v) * draw_l, (u - 0.5) * draw_w) for u, v in norm]
    # Tune epsilon for 40..90 points with the smallest deviation.
    eps = 0.004
    for _ in range(60):
        poly_m = simplify_closed(metres, eps)
        if len(poly_m) > TARGET_MAX:
            eps *= 1.25
        elif len(poly_m) < TARGET_MIN:
            eps /= 1.25
        else:
            break
    dev = max_deviation(metres[::3], poly_m)
    poly_norm = [(0.5 + ly / draw_w, 0.5 - lx / draw_l) for lx, ly in poly_m]
    return {'img': img, 'norm': poly_norm, 'dense_norm': norm,
            'points': len(poly_norm), 'dev_cm': dev * 100, 'eps_mm': eps * 1000}


def main():
    preview = None
    if '--preview' in sys.argv:
        preview = sys.argv[sys.argv.index('--preview') + 1]
    results = {}
    for veh in vehicles():
        r = extract(veh)
        results[veh['id']] = r
        print(f"{veh['id']:10s} points={r['points']:3d}  eps={r['eps_mm']:.1f}mm  "
              f"max deviation={r['dev_cm']:.2f}cm")
    lines = [
        '// Collision silhouettes traced from the car sprites\' alpha channel',
        '// by tools/extract-silhouettes.py — do not edit by hand.',
        '//',
        '// Each polygon is the outer alpha contour (threshold 40, mirrors',
        '// included) simplified to 40-90 points, in normalised image',
        '// coordinates [u, v]: u right, v down, 0..1 over the sprite image',
        '// (nose pointing up, so v=0 is the nose tip). Map to the car frame',
        '// exactly as render.js draws the sprite (see spriteDrawSize in',
        '// car.js): lx = (0.5 - v) * drawL, ly = (u - 0.5) * drawW, with',
        '// drawL = car length and drawW = car width / spriteBodyFrac.',
        'export const SILHOUETTES = {',
    ]
    for vid, r in results.items():
        pts = ', '.join(f'[{u:.4f}, {v:.4f}]' for u, v in r['norm'])
        lines.append(f'  {vid}: [{pts}],')
    lines.append('};')
    (ROOT / 'js/silhouettes.js').write_text('\n'.join(lines) + '\n')
    print('wrote js/silhouettes.js')
    if preview:
        make_preview(results, preview)
        print(f'wrote {preview}')


def make_preview(results, path):
    """All 10 sprites on asphalt with their collision polygon stroked over."""
    cell_w, cell_h, cols = 340, 760, 5
    rows = math.ceil(len(results) / cols)
    sheet = Image.new('RGB', (cell_w * cols, cell_h * rows), (71, 75, 82))
    draw = ImageDraw.Draw(sheet)
    for i, (vid, r) in enumerate(results.items()):
        img = r['img']
        scale = min((cell_w - 30) / img.width, (cell_h - 50) / img.height)
        w, h = round(img.width * scale), round(img.height * scale)
        x0 = (i % cols) * cell_w + (cell_w - w) // 2
        y0 = (i // cols) * cell_h + 34
        sheet.paste(img.resize((w, h), Image.LANCZOS), (x0, y0),
                    img.resize((w, h), Image.LANCZOS))
        poly = [(x0 + u * w, y0 + v * h) for u, v in r['norm']]
        draw.line(poly + poly[:1], fill=(255, 60, 60), width=2)
        draw.text(((i % cols) * cell_w + 12, (i // cols) * cell_h + 10),
                  f"{vid}  {r['points']}pts  dev {r['dev_cm']:.1f}cm",
                  fill=(255, 255, 255))
    sheet.save(path)


if __name__ == '__main__':
    main()
