// Custom level editor: top-down canvas with a prop palette, property panel,
// undo/redo, draft autosave, validation, export and play-test.
// Angles in the level model are degrees; the canvas works in world metres.
import {
  ITEM_DEFS, ITEM_TYPES, MAX_ITEMS, clearDraft, downloadLevel, isSolidType,
  levelToScenario, loadDraft, makeItem, saveDraft, serializeExport,
  upsertCustomLevel, validateLevel,
} from './custom.js';
import { applyCamera, drawBoundaryWall, drawCar, drawObstacles, drawScenery, drawTargets, fitCamera, onCarSpriteLoad } from './render.js';
import { pointInRect } from './collision.js';
import { CAR, currentVehicle } from './car.js';

const D2R = Math.PI / 180;
const TOOLS = [
  { id: 'select', label: 'Select / move', icon: '↖' },
  { id: 'pan', label: 'Pan view', icon: '✋' },
  { id: 'start', label: 'Start (player car)', icon: '🚗' },
  { id: 'target', label: 'Target bay', icon: '🎯' },
  ...ITEM_TYPES.map((t) => ({
    id: `item:${t}`, label: ITEM_DEFS[t].label,
    icon: { car: '🚙', wall: '🧱', cone: '🚧', barrier: '⛔', tree: '🌳', hedge: '🌿', post: '📍', curb: '▬', island: '🏝' }[t] || '▦',
  })),
  { id: 'erase', label: 'Eraser', icon: '⌫' },
];
const COLOR_TYPES = new Set(['car', 'wall', 'cone', 'barrier', 'hedge']);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round2 = (v) => Math.round(v * 100) / 100;
const normDeg = (a) => { let d = ((a + 180) % 360 + 360) % 360 - 180; return d === -180 ? 180 : d; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Mount the editor into `root`.
 * opts: { level, onBack(), onPlay(id), onSaved(level) }
 * Returns { destroy(), getLevel() }.
 */
export function mountEditor(root, opts) {
  let level = structuredClone(opts.level);
  let draftRestored = false;
  const draft = loadDraft(level.id);
  if (draft && draft.level && JSON.stringify(draft.level) !== JSON.stringify(level)
      && (!level.updatedAt || draft.savedAt > level.updatedAt)) {
    level = structuredClone(draft.level);
    draftRestored = true;
  }
  let savedSnapshot = JSON.stringify(opts.level);
  let tool = 'select';
  let selected = null; // {kind:'item',id} | {kind:'start'} | {kind:'target'}
  let snap = true;
  let cam = null;
  let undoStack = [];
  let redoStack = [];
  let hover = null; // world point under the pointer, for placement ghost
  let destroyed = false;
  let draftTimer = 0;

  root.innerHTML = `
  <div class="ed">
    <header class="ed-head">
      <button class="ed-btn" data-act="back" title="Back to custom levels">‹ Levels</button>
      <div class="ed-title"><b>Level editor</b><span class="ed-status" data-el="status"></span></div>
      <div class="ed-head-btns">
        <button class="ed-btn" data-act="undo" title="Undo (Ctrl+Z)">↩ Undo</button>
        <button class="ed-btn" data-act="redo" title="Redo (Ctrl+Shift+Z)">↪ Redo</button>
        <button class="ed-btn" data-act="export" title="Download this level as JSON">⬇ Export</button>
        <button class="ed-btn" data-act="copy" title="Copy level JSON to the clipboard">Copy JSON</button>
        <button class="ed-btn" data-act="clear" title="Remove all props">Clear props</button>
        <button class="ed-btn primary" data-act="save" title="Save (Ctrl+S)">Save</button>
        <button class="ed-btn play" data-act="play" title="Save and play-test">▶ Play</button>
      </div>
    </header>
    <div class="ed-banner" data-el="banner" ${draftRestored ? '' : 'hidden'}>
      Restored an autosaved draft with unsaved changes.
      <button class="ed-btn small" data-act="discard-draft">Discard draft</button>
    </div>
    <div class="ed-body">
      <nav class="ed-tools" aria-label="Tools and props">
        ${TOOLS.map((t) => `<button class="ed-tool" data-tool="${t.id}" title="${esc(t.label)}"><span class="ed-tool-icon">${t.icon}</span><span>${esc(t.label)}</span></button>`).join('')}
        <div class="ed-tools-note">Pick a prop, then tap the map to place it. Drag props to move them. Pinch or scroll to zoom.</div>
      </nav>
      <div class="ed-stage">
        <canvas class="ed-canvas" data-el="canvas"></canvas>
        <div class="ed-zoom">
          <button class="ed-btn" data-act="zoom-out" aria-label="Zoom out">−</button>
          <button class="ed-btn" data-act="zoom-fit">Fit</button>
          <button class="ed-btn" data-act="zoom-in" aria-label="Zoom in">+</button>
        </div>
        <div class="ed-hint" data-el="hint"></div>
      </div>
      <aside class="ed-props">
        <section>
          <h3>Level</h3>
          <label>Name <input data-f="name" maxlength="80"></label>
          <label>Description <textarea data-f="description" rows="2" maxlength="300"></textarea></label>
          <div class="ed-grid2">
            <label>Par (reversals) <input data-f="par" type="number" min="0" max="20" step="1"></label>
            <label>Ground colour <input data-f="bg" type="color"></label>
            <label>Map width (m) <input data-f="mapW" type="number" min="12" max="80" step="1"></label>
            <label>Map height (m) <input data-f="mapH" type="number" min="10" max="60" step="1"></label>
          </div>
          <label class="ed-check"><input type="checkbox" data-f="snap" checked> Snap to 0.25 m grid</label>
          <div class="ed-meta" data-el="meta"></div>
        </section>
        <section data-el="sel-section">
          <h3 data-el="sel-title">Selection</h3>
          <div data-el="sel-body"><p class="ed-muted">Nothing selected. Tap a prop, the start car or the target bay.</p></div>
        </section>
        <section>
          <h3>Checks</h3>
          <ul class="ed-checks" data-el="checks"></ul>
        </section>
      </aside>
    </div>
  </div>`;

  const $ = (sel) => root.querySelector(sel);
  const canvas = $('[data-el="canvas"]');
  const ctx = canvas.getContext('2d');
  const statusEl = $('[data-el="status"]');
  const hintEl = $('[data-el="hint"]');

  // ---------------------------------------------------------- state helpers

  const snapshot = () => JSON.stringify(level);
  const undoEntry = () => ({ level: snapshot(), selected: selected ? { ...selected } : null });
  const isDirty = () => snapshot() !== savedSnapshot;

  function selectedObject() {
    if (!selected) return null;
    if (selected.kind === 'start') return level.start;
    if (selected.kind === 'target') return level.target;
    return level.items.find((i) => i.id === selected.id) || null;
  }

  function pushUndo() {
    undoStack.push(undoEntry());
    if (undoStack.length > 100) undoStack.shift();
    redoStack = [];
  }

  /** Run a mutation as one undo step, then refresh everything. */
  function mutate(fn) {
    pushUndo();
    fn();
    afterChange();
  }

  function afterChange() {
    if (selected && !selectedObject()) selected = null;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => { saveDraft(level); updateStatus(); }, 350);
    updateStatus();
    syncProps();
    draw();
  }

  function updateStatus(extra = '') {
    const dirty = isDirty();
    statusEl.textContent = extra || (dirty ? 'Unsaved changes · draft autosaved' : 'Saved');
    statusEl.classList.toggle('dirty', dirty);
    $('[data-act="undo"]').disabled = !undoStack.length;
    $('[data-act="redo"]').disabled = !redoStack.length;
    $('[data-el="meta"]').textContent =
      `${level.items.length} / ${MAX_ITEMS} props · map ${level.map.w} × ${level.map.h} m`;
    const { errors, warnings } = validateLevel(level);
    const list = $('[data-el="checks"]');
    list.innerHTML = [
      ...errors.map((e) => `<li class="err">✕ ${esc(e)}</li>`),
      ...warnings.map((w) => `<li class="warn">⚠ ${esc(w)}</li>`),
    ].join('') || '<li class="ok">✓ Ready to play</li>';
  }

  function setTool(t) {
    tool = t;
    root.querySelectorAll('.ed-tool').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
    const hints = {
      select: 'Drag to move · drag empty ground to pan · Delete removes · [ ] rotate',
      pan: 'Drag to pan the view',
      start: 'Tap the map to place the player car start',
      target: 'Tap the map to place the target bay',
      erase: 'Tap a prop to delete it',
    };
    hintEl.textContent = hints[t] || `Tap the map to place: ${ITEM_DEFS[t.slice(5)]?.label || ''} (Esc for select)`;
    canvas.style.cursor = t === 'pan' ? 'grab' : t === 'select' ? 'default' : 'crosshair';
    draw();
  }

  // ---------------------------------------------------------- camera / drawing

  function fit() {
    const W = canvas.clientWidth || 800, H = canvas.clientHeight || 600;
    cam = fitCamera({ x: 0, y: 0, w: level.map.w, h: level.map.h }, W, H);
    cam.rot = 0; cam.ox = 0; cam.oy = 0;
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    return { W, H, dpr };
  }

  const toWorld = (px, py) => {
    const { W, H } = resize();
    return { x: cam.cx + (px - W / 2) / cam.ppm, y: cam.cy + (py - H / 2) / cam.ppm };
  };
  const snapVal = (v) => (snap ? Math.round(v / 0.25) * 0.25 : round2(v));

  function drawSelectionBox(o, w, h, angleDeg) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(angleDeg * D2R);
    ctx.strokeStyle = '#4fc3f7';
    ctx.lineWidth = 2.5 / cam.ppm;
    ctx.setLineDash([0.35, 0.22]);
    ctx.strokeRect(-w / 2 - 0.18, -h / 2 - 0.18, w + 0.36, h + 0.36);
    ctx.setLineDash([]);
    // rotate handle above the object
    const hy = -h / 2 - 1.0;
    ctx.beginPath(); ctx.moveTo(0, -h / 2 - 0.18); ctx.lineTo(0, hy); ctx.stroke();
    ctx.fillStyle = '#4fc3f7';
    ctx.beginPath(); ctx.arc(0, hy, Math.max(0.28, 11 / cam.ppm), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#06222e';
    ctx.font = `bold ${Math.max(0.34, 13 / cam.ppm)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⟳', 0, hy + 0.02);
    ctx.restore();
  }

  function draw() {
    if (destroyed) return;
    const { W, H, dpr } = resize();
    if (!W || !H) return;
    if (!cam) fit();
    const sc = levelToScenario(level);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#101318';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    applyCamera(ctx, cam, W, H, dpr);
    // map ground
    ctx.fillStyle = level.map.bg;
    ctx.fillRect(0, 0, level.map.w, level.map.h);
    // grid
    ctx.lineWidth = 1 / cam.ppm;
    for (let x = 0; x <= level.map.w; x += 1) {
      ctx.strokeStyle = x % 5 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, level.map.h); ctx.stroke();
    }
    for (let y = 0; y <= level.map.h; y += 1) {
      ctx.strokeStyle = y % 5 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(level.map.w, y); ctx.stroke();
    }
    // Same perimeter wall the player sees in game, just outside the map edge.
    drawBoundaryWall(ctx, { x: 0, y: 0, w: level.map.w, h: level.map.h });
    drawScenery(ctx, sc, 'ground');
    drawTargets(ctx, sc.targets, {}, 0);
    drawObstacles(ctx, sc);
    // start car + direction arrow + label
    const s = level.start, sa = s.angle * D2R;
    drawCar(ctx, { x: s.x, y: s.y, angle: sa, color: '#f4f5f7', vehicle: currentVehicle() });
    ctx.save();
    ctx.translate(s.x, s.y); ctx.rotate(sa);
    ctx.strokeStyle = '#66bb6a'; ctx.fillStyle = '#66bb6a'; ctx.lineWidth = 0.14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(CAR.length / 2 + 0.3, 0); ctx.lineTo(CAR.length / 2 + 1.5, 0); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(CAR.length / 2 + 2.0, 0); ctx.lineTo(CAR.length / 2 + 1.35, -0.34); ctx.lineTo(CAR.length / 2 + 1.35, 0.34);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    label(s.x, s.y - CAR.width / 2 - 0.75, 'START', '#a5d6a7');
    label(level.target.x, level.target.y - level.target.h / 2 - 0.55, 'TARGET', '#ffe082');
    drawScenery(ctx, sc, 'top');
    // placement ghost
    if (hover && tool.startsWith('item:')) {
      const def = ITEM_DEFS[tool.slice(5)];
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.translate(snapVal(hover.x), snapVal(hover.y));
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / cam.ppm; ctx.setLineDash([0.3, 0.2]);
      ctx.strokeRect(-def.w / 2, -def.h / 2, def.w, def.h);
      ctx.restore();
    }
    // selection
    const o = selectedObject();
    if (o) {
      if (selected.kind === 'start') drawSelectionBox(o, CAR.length, CAR.width, o.angle);
      else if (selected.kind === 'target') drawSelectionBox(o, o.w, o.h, o.angle);
      else drawSelectionBox(o, o.w, o.h, o.angle);
    }
    // Exact map edge, on top of the wall's inner face.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5 / cam.ppm;
    ctx.strokeRect(0, 0, level.map.w, level.map.h);
  }

  function label(x, y, text, color) {
    ctx.save();
    ctx.font = `bold ${Math.max(0.55, 13 / cam.ppm)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const w = ctx.measureText(text).width;
    ctx.fillRect(x - w / 2 - 0.18, y - 0.38, w + 0.36, 0.76);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // ---------------------------------------------------------- property panel

  const F = (name) => root.querySelector(`[data-f="${name}"]`);
  function setIfIdle(input, value) {
    if (document.activeElement !== input) input.value = value;
  }

  function syncProps() {
    setIfIdle(F('name'), level.name);
    setIfIdle(F('description'), level.description || '');
    setIfIdle(F('par'), level.par);
    setIfIdle(F('bg'), level.map.bg);
    setIfIdle(F('mapW'), level.map.w);
    setIfIdle(F('mapH'), level.map.h);
    renderSelectionProps();
  }

  function renderSelectionProps() {
    const body = $('[data-el="sel-body"]');
    const title = $('[data-el="sel-title"]');
    const o = selectedObject();
    if (!o) {
      title.textContent = 'Selection';
      body.innerHTML = '<p class="ed-muted">Nothing selected. Tap a prop, the start car or the target bay.</p>';
      return;
    }
    const kind = selected.kind;
    title.textContent = kind === 'start' ? 'Start (player car)'
      : kind === 'target' ? 'Target bay' : ITEM_DEFS[o.type].label;
    const num = (f, labelText, v, step = 0.25, min = '', max = '') =>
      `<label>${labelText} <input data-sf="${f}" type="number" step="${step}" min="${min}" max="${max}" value="${round2(v)}"></label>`;
    let html = `<div class="ed-grid2">
      ${num('x', 'X (m)', o.x)}${num('y', 'Y (m)', o.y)}
      ${num('angle', kind === 'target' ? 'Bay angle (°)' : 'Angle (°)', o.angle, 5, -180, 180)}`;
    if (kind === 'target') html += num('heading', 'Car heading (°)', o.heading, 5, -180, 180);
    if (kind !== 'start') html += `${num('w', 'Length (m)', o.w, 0.1, 0.1, 40)}${num('h', 'Width (m)', o.h, 0.1, 0.1, 40)}`;
    html += '</div>';
    html += `<label>Rotate <input data-sf="angleRange" type="range" min="-180" max="180" step="1" value="${Math.round(o.angle)}"></label>
      <div class="ed-row">
        <button class="ed-btn small" data-sact="rot-15">⟲ 15°</button>
        <button class="ed-btn small" data-sact="rot+15">⟳ 15°</button>
        <button class="ed-btn small" data-sact="rot-1">−1°</button>
        <button class="ed-btn small" data-sact="rot+1">+1°</button>
      </div>`;
    if (kind === 'item' && COLOR_TYPES.has(o.type)) {
      html += `<label>Colour <input data-sf="color" type="color" value="${esc(o.color || ITEM_DEFS[o.type].color || '#888888')}"></label>`;
    }
    if (kind === 'item') {
      html += `<div class="ed-row">
        <button class="ed-btn small" data-sact="duplicate">Duplicate</button>
        <button class="ed-btn small danger" data-sact="delete">Delete</button>
      </div>
      <p class="ed-muted">${isSolidType(o.type) ? 'Solid — crashing into it counts.' : 'Drivable — the car can roll over it.'}</p>`;
    }
    if (kind === 'target') html += '<p class="ed-muted">Park fully inside, facing the heading, and hold still for 1 second.</p>';
    body.innerHTML = html;

    body.querySelectorAll('[data-sf]').forEach((input) => {
      const field = input.dataset.sf;
      if (field === 'angleRange') {
        let snapped = false;
        input.addEventListener('pointerdown', () => { pushUndo(); snapped = true; });
        input.addEventListener('input', () => {
          if (!snapped) { pushUndo(); snapped = true; }
          setAngle(parseFloat(input.value));
          afterChangeLight();
        });
        input.addEventListener('change', () => { snapped = false; afterChange(); });
        return;
      }
      input.addEventListener('change', () => {
        mutate(() => {
          if (field === 'color') o.color = input.value;
          else {
            const v = parseFloat(input.value);
            if (!Number.isFinite(v)) return;
            if (field === 'angle') setAngle(v);
            else if (field === 'heading') o.heading = normDeg(v);
            else if (field === 'w' || field === 'h') o[field] = kind === 'target' ? clamp(v, 1, 15) : clamp(v, 0.1, 40);
            else o[field] = round2(v);
          }
        });
      });
    });
    body.querySelectorAll('[data-sact]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.sact;
        if (act.startsWith('rot')) mutate(() => setAngle(o.angle + parseFloat(act.slice(3))));
        else if (act === 'duplicate') duplicateSelected();
        else if (act === 'delete') deleteSelected();
      });
    });
  }

  function setAngle(deg) {
    const o = selectedObject();
    if (!o) return;
    const delta = normDeg(deg) - o.angle;
    o.angle = normDeg(deg);
    if (selected.kind === 'target') o.heading = normDeg(o.heading + delta);
  }

  /** Refresh canvas + status without rebuilding the property inputs (mid-drag/slider). */
  function afterChangeLight() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => saveDraft(level), 350);
    updateStatus();
    draw();
  }

  // level fields
  for (const name of ['name', 'description', 'par', 'bg', 'mapW', 'mapH']) {
    F(name).addEventListener('change', (e) => {
      mutate(() => {
        const v = e.target.value;
        if (name === 'name') level.name = v.trim() || 'Untitled level';
        else if (name === 'description') level.description = v;
        else if (name === 'par') level.par = clamp(Math.round(parseFloat(v) || 0), 0, 20);
        else if (name === 'bg') level.map.bg = v;
        else if (name === 'mapW') level.map.w = clamp(Math.round(parseFloat(v) || level.map.w), 12, 80);
        else if (name === 'mapH') level.map.h = clamp(Math.round(parseFloat(v) || level.map.h), 10, 60);
      });
    });
  }
  F('snap').addEventListener('change', (e) => { snap = e.target.checked; draw(); });

  // ---------------------------------------------------------- actions

  function duplicateSelected() {
    const o = selectedObject();
    if (!o || selected.kind !== 'item') return;
    if (level.items.length >= MAX_ITEMS) { updateStatus(`Prop limit reached (${MAX_ITEMS})`); return; }
    mutate(() => {
      const copy = makeItem(o.type, round2(o.x + 1), round2(o.y + 1),
        { w: o.w, h: o.h, angle: o.angle, color: o.color });
      level.items.push(copy);
      selected = { kind: 'item', id: copy.id };
    });
  }

  function deleteSelected() {
    if (!selected || selected.kind !== 'item') return;
    const id = selected.id;
    mutate(() => {
      level.items = level.items.filter((i) => i.id !== id);
      selected = null;
    });
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(undoEntry());
    const entry = undoStack.pop();
    level = JSON.parse(entry.level);
    selected = entry.selected;
    afterChange();
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(undoEntry());
    const entry = redoStack.pop();
    level = JSON.parse(entry.level);
    selected = entry.selected;
    afterChange();
  }

  function save({ quiet = false } = {}) {
    const { errors, warnings } = validateLevel(level);
    if (errors.length && !quiet) {
      const ok = confirm(`This level has problems:\n\n${errors.join('\n')}\n\nSave anyway? (Play-test stays blocked until fixed.)`);
      if (!ok) return false;
    }
    const saved = upsertCustomLevel(level);
    if (!saved) {
      updateStatus('Save failed — level data invalid or browser storage full');
      alert('Could not save this level. Check the Checks panel, or free up browser storage.');
      return false;
    }
    level = structuredClone(saved);
    savedSnapshot = snapshot();
    clearDraft(level.id);
    $('[data-el="banner"]').hidden = true;
    updateStatus(warnings.length ? `Saved · ${warnings.length} warning(s)` : 'Saved');
    syncProps();
    draw();
    opts.onSaved?.(structuredClone(level));
    return true;
  }

  function play() {
    const { errors } = validateLevel(level);
    if (errors.length) {
      updateStatus('Fix the ✕ checks before play-testing');
      $('[data-el="checks"]').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      alert(`This level can't be play-tested yet:\n\n${errors.join('\n')}`);
      return;
    }
    if (save({ quiet: true })) opts.onPlay?.(level.id);
  }

  root.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'back') opts.onBack?.();
      else if (act === 'undo') undo();
      else if (act === 'redo') redo();
      else if (act === 'save') save();
      else if (act === 'play') play();
      else if (act === 'export') downloadLevel(level);
      else if (act === 'copy') copyJson();
      else if (act === 'clear') {
        if (level.items.length && confirm(`Remove all ${level.items.length} props? Start and target stay.`)) {
          mutate(() => { level.items = []; selected = null; });
        }
      } else if (act === 'discard-draft') {
        clearDraft(level.id);
        level = structuredClone(opts.level);
        savedSnapshot = snapshot();
        undoStack = []; redoStack = []; selected = null;
        $('[data-el="banner"]').hidden = true;
        fit(); afterChange();
      } else if (act === 'zoom-in') zoomBy(1.25);
      else if (act === 'zoom-out') zoomBy(0.8);
      else if (act === 'zoom-fit') { fit(); draw(); }
      btn.blur();
    });
  });

  async function copyJson() {
    const text = serializeExport(level);
    try {
      await navigator.clipboard.writeText(text);
      updateStatus('Level JSON copied to clipboard');
    } catch {
      prompt('Copy the level JSON:', text);
    }
  }

  root.querySelectorAll('.ed-tool').forEach((btn) => {
    btn.addEventListener('click', () => { setTool(btn.dataset.tool); btn.blur(); });
  });

  function zoomBy(f, px, py) {
    const { W, H } = resize();
    const cx = px ?? W / 2, cy = py ?? H / 2;
    const before = toWorld(cx, cy);
    cam.ppm = clamp(cam.ppm * f, 4, 160);
    const after = toWorld(cx, cy);
    cam.cx += before.x - after.x;
    cam.cy += before.y - after.y;
    draw();
  }

  // ---------------------------------------------------------- pointer interaction

  const pointers = new Map();
  let drag = null; // {mode:'move'|'pan'|'rotate'|'pinch', ...}

  function hitTest(p) {
    const margin = Math.max(0.12, 10 / cam.ppm);
    for (let i = level.items.length - 1; i >= 0; i--) {
      const it = level.items[i];
      if (it.type === 'tree') {
        if (Math.hypot(p.x - it.x, p.y - it.y) <= it.w / 2 + margin) return { kind: 'item', id: it.id };
      } else if (pointInRect(p.x, p.y, { x: it.x, y: it.y, hw: it.w / 2, hh: it.h / 2, angle: it.angle * D2R }, margin)) {
        return { kind: 'item', id: it.id };
      }
    }
    const s = level.start;
    if (pointInRect(p.x, p.y, { x: s.x, y: s.y, hw: CAR.length / 2, hh: CAR.width / 2, angle: s.angle * D2R }, margin)) {
      return { kind: 'start' };
    }
    const t = level.target;
    if (pointInRect(p.x, p.y, { x: t.x, y: t.y, hw: t.w / 2, hh: t.h / 2, angle: t.angle * D2R }, margin)) {
      return { kind: 'target' };
    }
    return null;
  }

  function rotateHandlePos() {
    const o = selectedObject();
    if (!o) return null;
    const h = selected.kind === 'start' ? CAR.width : o.h;
    const a = o.angle * D2R;
    const d = h / 2 + 1.0;
    return { x: o.x + Math.sin(a) * d, y: o.y - Math.cos(a) * d };
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    pointers.set(e.pointerId, { px, py });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      drag = { mode: 'pinch', dist: Math.hypot(a.px - b.px, a.py - b.py), mid: { px: (a.px + b.px) / 2, py: (a.py + b.py) / 2 } };
      return;
    }
    const p = toWorld(px, py);
    if (tool.startsWith('item:')) {
      if (level.items.length >= MAX_ITEMS) { updateStatus(`Prop limit reached (${MAX_ITEMS})`); return; }
      mutate(() => {
        const it = makeItem(tool.slice(5), snapVal(p.x), snapVal(p.y));
        level.items.push(it);
        selected = { kind: 'item', id: it.id };
      });
      return;
    }
    if (tool === 'start' || tool === 'target') {
      mutate(() => {
        level[tool].x = snapVal(p.x);
        level[tool].y = snapVal(p.y);
        selected = { kind: tool };
      });
      return;
    }
    if (tool === 'erase') {
      const hit = hitTest(p);
      if (hit?.kind === 'item') {
        selected = hit;
        deleteSelected();
      }
      return;
    }
    if (tool === 'pan' || e.button === 1) {
      drag = { mode: 'pan', px, py };
      return;
    }
    // select tool
    const handle = rotateHandlePos();
    if (handle && Math.hypot(p.x - handle.x, p.y - handle.y) <= Math.max(0.45, 16 / cam.ppm)) {
      pushUndo();
      drag = { mode: 'rotate' };
      return;
    }
    const hit = hitTest(p);
    if (hit) {
      selected = hit;
      const o = selectedObject();
      pushUndo();
      drag = { mode: 'move', dx: o.x - p.x, dy: o.y - p.y, moved: false };
      syncProps();
      draw();
    } else {
      selected = null;
      drag = { mode: 'pan', px, py };
      syncProps();
      draw();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    hover = toWorld(px, py);
    if (!pointers.has(e.pointerId)) { if (tool.startsWith('item:')) draw(); return; }
    pointers.set(e.pointerId, { px, py });
    if (!drag) return;
    if (drag.mode === 'pinch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.px - b.px, a.py - b.py);
      const mid = { px: (a.px + b.px) / 2, py: (a.py + b.py) / 2 };
      if (drag.dist > 0) zoomBy(dist / drag.dist, mid.px, mid.py);
      cam.cx -= (mid.px - drag.mid.px) / cam.ppm;
      cam.cy -= (mid.py - drag.mid.py) / cam.ppm;
      drag.dist = dist; drag.mid = mid;
      draw();
      return;
    }
    if (drag.mode === 'pan') {
      cam.cx -= (px - drag.px) / cam.ppm;
      cam.cy -= (py - drag.py) / cam.ppm;
      drag.px = px; drag.py = py;
      draw();
      return;
    }
    const p = toWorld(px, py);
    const o = selectedObject();
    if (!o) return;
    if (drag.mode === 'move') {
      o.x = snapVal(p.x + drag.dx);
      o.y = snapVal(p.y + drag.dy);
      drag.moved = true;
      afterChangeLight();
      syncSelectionNumbers();
    } else if (drag.mode === 'rotate') {
      let deg = Math.atan2(p.y - o.y, p.x - o.x) / D2R + 90;
      deg = snap ? Math.round(deg / 5) * 5 : Math.round(deg);
      setAngle(deg);
      afterChangeLight();
      syncSelectionNumbers();
    }
  });

  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (drag && (drag.mode === 'move' || drag.mode === 'rotate')) {
      if (drag.mode === 'move' && !drag.moved) undoStack.pop(); // plain tap-select: no undo step
      afterChange();
    }
    if (pointers.size === 0) drag = null;
    else if (drag?.mode === 'pinch') drag = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => { hover = null; draw(); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    zoomBy(e.deltaY < 0 ? 1.12 : 0.89, e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function syncSelectionNumbers() {
    const o = selectedObject();
    if (!o) return;
    for (const f of ['x', 'y', 'angle', 'heading']) {
      const input = root.querySelector(`[data-sf="${f}"]`);
      if (input && document.activeElement !== input && o[f] !== undefined) input.value = round2(o[f]);
    }
    const range = root.querySelector('[data-sf="angleRange"]');
    if (range && document.activeElement !== range) range.value = Math.round(o.angle);
  }

  // ---------------------------------------------------------- keyboard

  function onKey(e) {
    // The editor is destroyed when leaving its route; while mounted it owns
    // these shortcuts unless the user is typing in a field (checked below).
    if (destroyed || root.hidden) return;
    const tag = document.activeElement?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
    if (typing) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
    else if (e.key === 'Escape') {
      if (tool !== 'select') setTool('select');
      else { selected = null; syncProps(); draw(); }
    } else if (e.key === '[' || e.key === ']') {
      const o = selectedObject();
      if (o) mutate(() => setAngle(o.angle + (e.key === ']' ? 15 : -15)));
    } else if (e.key.startsWith('Arrow')) {
      const o = selectedObject();
      if (!o) return;
      e.preventDefault();
      const d = e.shiftKey ? 0.5 : 0.1;
      mutate(() => {
        if (e.key === 'ArrowLeft') o.x = round2(o.x - d);
        if (e.key === 'ArrowRight') o.x = round2(o.x + d);
        if (e.key === 'ArrowUp') o.y = round2(o.y - d);
        if (e.key === 'ArrowDown') o.y = round2(o.y + d);
      });
    }
  }
  document.addEventListener('keydown', onKey);

  const ro = new ResizeObserver(() => { if (!cam) fit(); draw(); });
  ro.observe(canvas);
  const offSprites = onCarSpriteLoad(() => { if (!destroyed) draw(); });

  setTool('select');
  syncProps();
  updateStatus(draftRestored ? 'Draft restored · unsaved changes' : '');
  requestAnimationFrame(() => { fit(); draw(); });

  return {
    getLevel: () => structuredClone(level),
    destroy() {
      destroyed = true;
      clearTimeout(draftTimer);
      if (isDirty()) saveDraft(level);
      document.removeEventListener('keydown', onKey);
      ro.disconnect();
      offSprites();
      root.innerHTML = '';
    },
  };
}
