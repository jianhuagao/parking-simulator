// Boot, hash routing and DOM glue.
//   #/                  scenario groups (+ custom levels section)
//   #/group/<groupId>   the levels of one group
//   #/play/<scenarioId> a level (built-in id, sample-<id> or custom-<id>)
//   #/custom            main menu, scrolled to custom levels
//   #/editor/new        new custom level in the editor
//   #/editor/<id>       edit a custom level
import { Game } from './game.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { buildGroupCards, buildLevelCards, formatBest, progressSummary, renderThumbnails } from './menu.js';
import { getGroup, getScenario, GROUPS, nextScenario, SCENARIOS } from './scenarios.js';
import {
  cloneLevel, deleteCustomLevel, downloadLevel, getCustomLevel, levelToScenario,
  loadCustomLevels, loadDraft, newCustomLevel, parseImportedLevel, saveDraft,
  upsertCustomLevel, validateLevel,
} from './custom.js';
import { mountEditor } from './editor.js';
import { SAMPLE_LEVELS, getSampleLevel } from './samples.js';
import { carSpriteUrl, onCarSpriteLoad, preloadCarSprite, renderPreview } from './render.js';
import { bodyRect, centerToRear, currentVehicle, setVehicle, VEHICLES } from './car.js';
import * as storage from './storage.js';

const $ = (sel) => document.querySelector(sel);

const els = {
  menuView: $('#menu-view'),
  gameView: $('#game-view'),
  editorView: $('#editor-view'),
  customList: $('#custom-list'),
  sampleList: $('#sample-list'),
  customSummary: $('#custom-summary'),
  customStatus: $('#custom-status'),
  importOverlay: $('#import-overlay'),
  track: $('#card-track'),
  vehicleTrack: $('#vehicle-track'),
  vehicleSummary: $('#vehicle-summary'),
  summary: $('#progress-summary'),
  resume: $('#resume-btn'),
  groupOverlay: $('#group-overlay'),
  levelGrid: $('#level-grid'),
  canvas: $('#world'),
  title: $('#scen-title'),
  rev: $('#stat-rev'),
  par: $('#stat-par'),
  starRev: $('#star-rev'),
  crashes: $('#stat-crashes'),
  starCrash: $('#star-crash'),
  options: $('#options-panel'),
  fps: $('#hud-fps'),
  touch: $('#touch-controls'),
  successOverlay: $('#overlay-success'),
  toast: $('#toast'),
};

setVehicle(storage.loadVehicleId()); // unknown/missing id → default vehicle
preloadCarSprite(currentVehicle().id);
const settings = storage.loadSettings();
const coarse = matchMedia('(pointer: coarse)').matches;
if (settings.touch === null) settings.touch = coarse;
if (settings.hiRes === null) settings.hiRes = !coarse; // phones default to the faster resolution

const input = new Input();
const sound = new Sound();
sound.setEnabled(settings.sound);
input.bindTouch(els.touch);

let current = null;
let resumeId = null; // level left unfinished; its game state is kept so it can be resumed

const game = new Game(els.canvas, input, {
  onFrame: (g) => { updateHud(g); syncSound(); sound.update(g); },
  onSuccess: showSuccess,
  onCurb: (speed) => sound.curb(speed),
  onStage: (i) => { if (current?.stageHints?.[i]) toast(current.stageHints[i]); },
  onCrash: (isNew, impact) => {
    if (!isNew) return;
    sound.bump(impact);
    if (navigator.vibrate && settings.touch) navigator.vibrate(60);
  },
});

window.__game = game; // handy for debugging from the console
window.__sound = sound;
input.on('reset', () => restart());

// ------------------------------------------------------------ menu

$('#scroll-left').addEventListener('click', () => scrollCards(-1));
$('#scroll-right').addEventListener('click', () => scrollCards(1));
els.track.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && els.track.scrollWidth > els.track.clientWidth) {
    els.track.scrollLeft += e.deltaY;
    e.preventDefault();
  }
}, { passive: false });

function scrollCards(dir) {
  const card = els.track.firstElementChild;
  const step = card ? card.getBoundingClientRect().width + 16 : 300;
  els.track.scrollBy({ left: dir * step, behavior: 'smooth' });
}

els.groupOverlay.addEventListener('click', (e) => {
  if (e.target === els.groupOverlay) nav('#/');
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || els.menuView.hidden) return;
  if (!els.importOverlay.hidden) closeImport();
  else if (!els.groupOverlay.hidden) nav('#/');
});


// ------------------------------------------------------------ vehicle picker

function renderVehicleList() {
  const cur = currentVehicle();
  els.vehicleSummary.textContent = `${cur.label} · ${cur.ref}`;
  els.vehicleTrack.innerHTML = '';
  for (const v of VEHICLES) {
    const btn = document.createElement('button');
    btn.className = `vehicle-card${v.id === cur.id ? ' selected' : ''}`;
    btn.dataset.vehicle = v.id;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', v.id === cur.id ? 'true' : 'false');
    btn.innerHTML = `
      <img class="v-sprite" alt="" loading="lazy" draggable="false">
      <div class="v-label"></div>
      <div class="v-ref"></div>
      <div class="v-dims"></div>`;
    btn.querySelector('.v-label').textContent = v.label;
    btn.querySelector('.v-ref').textContent = v.ref;
    btn.querySelector('.v-dims').textContent =
      `${Math.round(v.length * 1000)}×${Math.round(v.width * 1000)} mm · 轴距 ${Math.round(v.wheelbase * 1000)}`;
    btn.addEventListener('click', () => {
      if (v.id === currentVehicle().id) return;
      setVehicle(v.id);
      preloadCarSprite(v.id);
      storage.saveVehicleId(v.id);
      resumeId = null; // a half-finished run was in the old car
      showMenu();
    });
    const img = btn.querySelector('img.v-sprite');
    img.src = carSpriteUrl(v.id);
    // Same on-screen scale for every car: height ∝ real length (MINI short,
    // Maybach long), width follows the sprite's own aspect.
    img.style.height = `${Math.round(64 * v.length / 5.469)}px`;
    els.vehicleTrack.appendChild(btn);
  }
  const sel = els.vehicleTrack.querySelector('.vehicle-card.selected');
  if (sel) els.vehicleTrack.scrollLeft = Math.max(0, sel.offsetLeft - els.vehicleTrack.offsetLeft - 8);
}

// ------------------------------------------------------------ custom levels

const customScenarioCache = new Map(); // id -> {updatedAt, scenario}
function customScenario(id) {
  const level = getCustomLevel(id);
  if (!level) return null;
  const hit = customScenarioCache.get(id);
  if (hit && hit.updatedAt === level.updatedAt) return hit.scenario;
  const scenario = levelToScenario(level);
  customScenarioCache.set(id, { updatedAt: level.updatedAt, scenario });
  return scenario;
}
const sampleScenarioCache = new Map();
function sampleScenario(id) {
  const level = getSampleLevel(id);
  if (!level) return null;
  if (!sampleScenarioCache.has(id)) {
    sampleScenarioCache.set(id, { ...levelToScenario(level), sample: true });
  }
  return sampleScenarioCache.get(id);
}
/** Built-in scenario, a sample level, or a custom level converted to one; null if unknown. */
function findScenario(id) {
  return getScenario(id) || sampleScenario(id) || customScenario(id);
}
const isCustom = (s) => !!s?.custom;
const isSample = (s) => !!s?.sample;
function nextSample(id) {
  const i = SAMPLE_LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < SAMPLE_LEVELS.length ? SAMPLE_LEVELS[i + 1] : null;
}

function customStatus(text, kind = '') {
  els.customStatus.textContent = text;
  els.customStatus.className = `custom-status ${kind}`;
}

function renderSampleList(progress) {
  els.sampleList.innerHTML = '';
  for (const level of SAMPLE_LEVELS) {
    const scenario = sampleScenario(level.id);
    const best = progress[level.id];
    const card = document.createElement('article');
    card.className = 'custom-card sample';
    card.innerHTML = `
      <div class="thumb"><canvas></canvas></div>
      <div class="card-body">
        <div class="card-head"><h3></h3><span class="diff">Sample</span></div>
        <p></p>
        <div class="custom-meta"></div>
        <div class="best"></div>
        <div class="custom-actions">
          <button class="btn small primary" data-sa="play">▶ Play</button>
          <button class="btn small" data-sa="copy">Copy to my levels</button>
        </div>
      </div>`;
    card.querySelector('h3').textContent = level.name;
    card.querySelector('p').textContent = level.description || 'Sample level';
    card.querySelector('.custom-meta').textContent =
      `${level.items.length} props · par ${level.par} · ${level.map.w}×${level.map.h} m`;
    card.querySelector('.best').textContent = best ? formatBest(best, level.par) : 'Not completed yet';
    card.querySelectorAll('[data-sa]').forEach((btn) => btn.addEventListener('click', () => {
      if (btn.dataset.sa === 'play') nav(`#/play/${level.id}`);
      else {
        const copy = upsertCustomLevel(cloneLevel(level));
        if (!copy) { customStatus('Copy failed — browser storage may be full.', 'error'); return; }
        customStatus(`Copied “${level.name}” to your levels as “${copy.name}” — edit it below.`, 'ok');
        showMenu(null, { scrollCustom: true });
      }
    }));
    els.sampleList.appendChild(card);
    requestAnimationFrame(() => {
      const b = bodyRect(centerToRear(scenario.start));
      renderPreview(card.querySelector('canvas'), scenario, { x: b.x, y: b.y, angle: b.angle });
    });
  }
}

function renderCustomList(progress) {
  const levels = loadCustomLevels().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  els.customSummary.textContent = levels.length
    ? `${levels.length} level${levels.length === 1 ? '' : 's'} saved in this browser`
    : 'None yet — make your first one';
  els.customList.innerHTML = '';
  if (!levels.length) {
    els.customList.innerHTML = '<div class="custom-empty">No custom levels yet.<br>Tap <b>＋ New level</b> to build one, or <b>Import…</b> a level JSON someone shared.</div>';
    return;
  }
  for (const level of levels) {
    const scenario = levelToScenario(level);
    const best = progress[level.id];
    const { errors } = validateLevel(level);
    const card = document.createElement('article');
    card.className = 'custom-card';
    card.innerHTML = `
      <div class="thumb"><canvas></canvas></div>
      <div class="card-body">
        <div class="card-head"><h3></h3><span class="diff">Custom</span></div>
        <p></p>
        <div class="custom-meta"></div>
        <div class="best"></div>
        <div class="custom-actions">
          <button class="btn small primary" data-ca="play">▶ Play</button>
          <button class="btn small" data-ca="edit">✎ Edit</button>
          <button class="btn small" data-ca="duplicate">Duplicate</button>
          <button class="btn small" data-ca="export">Export</button>
          <button class="btn small danger" data-ca="delete">Delete</button>
        </div>
      </div>`;
    card.querySelector('h3').textContent = level.name;
    card.querySelector('p').textContent = level.description || 'Custom level';
    const when = level.updatedAt ? new Date(level.updatedAt).toLocaleString() : '';
    card.querySelector('.custom-meta').textContent =
      `${level.items.length} props · par ${level.par} · ${level.map.w}×${level.map.h} m${when ? ` · updated ${when}` : ''}${errors.length ? ' · ⚠ needs fixes before play' : ''}`;
    card.querySelector('.best').textContent = best ? formatBest(best, level.par) : 'Not completed yet';
    card.querySelectorAll('[data-ca]').forEach((btn) => btn.addEventListener('click', () => {
      const act = btn.dataset.ca;
      if (act === 'play') {
        if (errors.length) { customStatus(`“${level.name}” can't be played yet: ${errors[0]}`, 'error'); return; }
        nav(`#/play/${level.id}`);
      } else if (act === 'edit') nav(`#/editor/${level.id}`);
      else if (act === 'duplicate') {
        const copy = upsertCustomLevel(cloneLevel(level));
        if (!copy) { customStatus('Duplicate failed — browser storage may be full.', 'error'); return; }
        customStatus(`Duplicated as “${copy.name}”.`, 'ok');
        showMenu();
      } else if (act === 'export') downloadLevel(level);
      else if (act === 'delete') {
        if (confirm(`Delete custom level “${level.name}”? This cannot be undone.`)) {
          deleteCustomLevel(level.id);
          customScenarioCache.delete(level.id);
          customStatus(`Deleted “${level.name}”.`, 'ok');
          showMenu();
        }
      }
    }));
    els.customList.appendChild(card);
    requestAnimationFrame(() => {
      const b = bodyRect(centerToRear(scenario.start));
      renderPreview(card.querySelector('canvas'), scenario, { x: b.x, y: b.y, angle: b.angle });
    });
  }
}

$('#custom-new').addEventListener('click', () => nav('#/editor/new'));

// Import: file picker + paste dialog. Imported levels always get a fresh id if
// theirs is taken, so importing never overwrites an existing level.
function importLevelText(text) {
  const { ok, level, errors } = parseImportedLevel(text);
  if (!ok) return { ok: false, errors };
  if (getCustomLevel(level.id)) level.id = cloneLevel(level).id;
  const saved = upsertCustomLevel(level);
  if (!saved) return { ok: false, errors: ['Could not save the imported level — browser storage may be full.'] };
  return { ok: true, level: saved };
}
function finishImport(result) {
  if (!result.ok) {
    const msg = `Import failed:\n${result.errors.join('\n')}`;
    const errEl = $('#import-error');
    errEl.textContent = msg;
    errEl.hidden = false;
    customStatus(msg.replace('\n', ' '), 'error');
    return false;
  }
  els.importOverlay.hidden = true;
  document.body.classList.remove('modal-open');
  customStatus(`Imported “${result.level.name}” — find it in your custom levels below.`, 'ok');
  showMenu(null, { scrollCustom: true });
  return true;
}
const importFile = $('#custom-import-file');
async function handleImportFile(file) {
  if (!file) return;
  try {
    finishImport(importLevelText(await file.text()));
  } catch {
    finishImport({ ok: false, errors: ['Could not read that file.'] });
  }
  importFile.value = '';
}
importFile.addEventListener('change', () => handleImportFile(importFile.files[0]));
$('#custom-import-btn').addEventListener('click', () => {
  $('#import-error').hidden = true;
  els.importOverlay.hidden = false;
  document.body.classList.add('modal-open');
});
$('#import-file-btn').addEventListener('click', () => importFile.click());
$('#import-paste-btn').addEventListener('click', () => {
  const text = $('#import-text').value.trim();
  if (!text) { finishImport({ ok: false, errors: ['Paste the level JSON first, or choose a file.'] }); return; }
  if (finishImport(importLevelText(text))) $('#import-text').value = '';
});
const closeImport = () => { els.importOverlay.hidden = true; document.body.classList.remove('modal-open'); };
$('#import-close').addEventListener('click', closeImport);
$('#import-cancel').addEventListener('click', closeImport);
els.importOverlay.addEventListener('click', (e) => { if (e.target === els.importOverlay) closeImport(); });

// ------------------------------------------------------------ options


const OPTION_KEYS = ['sensors', 'trail', 'hiRes', 'cacheScene', 'touch', 'sound'];

function syncOptions() {
  for (const k of OPTION_KEYS) {
    const cb = document.getElementById(`opt-${k}`);
    cb.checked = !!settings[k];
  }
  els.touch.hidden = !settings.touch;
  const sb = $('#btn-sound');
  sb.textContent = settings.sound ? '🔊' : '🔇';
  sb.classList.toggle('off', !settings.sound);
  els.gameView.classList.toggle('touch-on', !!settings.touch);
}

for (const k of OPTION_KEYS) {
  document.getElementById(`opt-${k}`).addEventListener('change', (e) => {
    const v = e.target.checked;
    settings[k] = v;
    storage.saveSettings(settings);
    sound.setEnabled(settings.sound);
    syncOptions();
    e.target.blur();
  });
}

$('#btn-options').addEventListener('click', (e) => {
  e.stopPropagation();
  els.options.hidden = !els.options.hidden;
  e.currentTarget.blur();
});
document.addEventListener('pointerdown', (e) => {
  if (!els.options.hidden && !els.options.contains(e.target) && e.target.id !== 'btn-options') {
    els.options.hidden = true;
  }
});

// ------------------------------------------------------------ game buttons

const groupHash = () => {
  if (!current) return '#/';
  return isCustom(current) ? '#/custom' : `#/group/${current.group}`;
};
const blurAfter = (fn) => (e) => { e.currentTarget.blur(); fn(); };
$('#btn-menu').addEventListener('click', blurAfter(() => nav(groupHash())));
$('#btn-edit').addEventListener('click', blurAfter(() => {
  if (isCustom(current) && !isSample(current)) nav(`#/editor/${current.customId}`);
}));
$('#btn-reset').addEventListener('click', blurAfter(() => restart()));
$('#btn-sound').addEventListener('click', blurAfter(() => {
  settings.sound = !settings.sound;
  storage.saveSettings(settings);
  sound.setEnabled(settings.sound);
  syncOptions();
}));
// Full screen (hidden where the Fullscreen API is unavailable, e.g. iPhone Safari).
const fsBtn = $('#btn-fullscreen');
const root = document.documentElement;
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
if (document.fullscreenEnabled || document.webkitFullscreenEnabled) {
  fsBtn.hidden = false;
  fsBtn.addEventListener('click', blurAfter(() => {
    if (fsElement()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
  }));
  const syncFs = () => {
    const on = !!fsElement();
    fsBtn.classList.toggle('is-fs', on);
    fsBtn.title = on ? 'Exit full screen' : 'Full screen';
    fsBtn.setAttribute('aria-label', fsBtn.title);
  };
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
}

$('#success-restart').addEventListener('click', blurAfter(() => restart()));
$('#success-menu').addEventListener('click', blurAfter(() => nav(groupHash())));
$('#success-next').addEventListener('click', blurAfter(() => {
  if (isSample(current)) {
    const n = nextSample(current.id);
    nav(n ? `#/play/${n.id}` : '#/custom');
    return;
  }
  if (isCustom(current)) { nav(`#/editor/${current.customId}`); return; }
  const n = current && nextScenario(current.id);
  if (n) nav(`#/play/${n.id}`);
}));

// Sound plays only in a running game while the page is in the foreground.
function syncSound() {
  sound.setActive(!!current && !document.hidden && document.hasFocus());
}
document.addEventListener('visibilitychange', syncSound);
window.addEventListener('blur', syncSound);
window.addEventListener('focus', syncSound);

function restart() {
  if (!current) return;
  els.successOverlay.hidden = true;
  game.reset();
}

// ------------------------------------------------------------ HUD

const hudCache = {};
function setText(el, key, text) {
  if (hudCache[key] !== text) { hudCache[key] = text; el.textContent = text; }
}

function updateHud(g) {
  setText(els.rev, 'rev', String(g.reversals));
  setText(els.par, 'par', `/${current.par}`);
  els.starRev.hidden = g.reversals > current.par;
  setText(els.crashes, 'crashes', String(g.crashes));
  els.starCrash.hidden = g.crashes > 0;
  setText(els.fps, 'fps', g.fps ? String(g.fps) : '–');
  // Front-wheel angle (the sprite's wheels are tucked under the body).
  const pct = Math.max(-1, Math.min(1, (g.steer * 180 / Math.PI) / currentVehicle().maxSteerDeg));
  if (Math.abs(pct - (hudCache.steerPct ?? 2)) > 0.01) {
    hudCache.steerPct = pct;
    const needle = $('#steer-needle');
    if (needle) needle.style.transform = `translateX(${Math.round(pct * 30)}px)`;
  }
}

// ------------------------------------------------------------ success

function showSuccess(result) {
  const { best, isNewBest, previous } = storage.recordResult(current.id, result, currentVehicle().id);
  const revStar = result.reversals <= current.par, crashStar = result.crashes === 0;
  const perfect = revStar && crashStar;
  $('#success-icon').textContent = perfect ? '★' : '✓';
  $('#success-icon').classList.toggle('star', perfect);
  $('#success-title').textContent = perfect ? 'Perfect!' : 'Parked!';
  $('#success-rev').textContent = `${result.reversals}${revStar ? ' ★' : ''}`;
  $('#success-par').textContent = `Par: ${current.par}`;
  $('#success-crashes').textContent = `${result.crashes}${crashStar ? ' ★' : ''}`;
  $('#success-best').textContent = formatBest(best, current.par);
  $('#success-newbest').hidden = !(isNewBest && previous);
  $('#success-first').hidden = !!previous;
  const next = $('#success-next');
  if (isSample(current)) {
    const n = nextSample(current.id);
    next.disabled = false;
    next.textContent = n ? 'Next sample →' : 'Custom levels';
    $('#success-menu').textContent = 'Custom levels';
  } else if (isCustom(current)) {
    next.disabled = false;
    next.textContent = '✎ Back to editor';
    $('#success-menu').textContent = 'Custom levels';
  } else {
    const n = nextScenario(current.id);
    next.disabled = !n;
    next.textContent = n ? 'Next scenario →' : 'All scenarios done';
    $('#success-menu').textContent = 'Back to levels';
  }
  els.successOverlay.hidden = false;
  setTimeout(() => (next.disabled ? $('#success-restart') : next).focus({ preventScroll: true }), 50);
}

// ------------------------------------------------------------ routing

let toastTimer = 0;
function toast(text, ms = 4500) {
  els.toast.textContent = text;
  els.toast.hidden = false;
  els.toast.classList.remove('fade');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}
function hideToast() {
  clearTimeout(toastTimer);
  els.toast.classList.add('fade');
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, 800); // after the fade-out
}
els.toast.addEventListener('pointerdown', (e) => { e.stopPropagation(); hideToast(); });

let editorInstance = null;
function closeEditor() {
  if (editorInstance) { editorInstance.destroy(); editorInstance = null; }
  els.editorView.hidden = true;
}

// Sprites load async; refresh menu thumbnails (vector → sprite) as they land.
let spriteThumbTimer = 0;
onCarSpriteLoad(() => {
  if (els.menuView.hidden) return;
  clearTimeout(spriteThumbTimer);
  spriteThumbTimer = setTimeout(() => {
    if (els.menuView.hidden) return;
    renderThumbnails(els.track, SCENARIOS);
    if (!els.groupOverlay.hidden) renderThumbnails(els.levelGrid, SCENARIOS);
  }, 120);
});

function showMenu(group = null, { scrollCustom = false } = {}) {
  closeEditor();
  if (current) resumeId = game.state === 'playing' ? current.id : null;
  current = null;
  sound.setActive(false);
  game.stop();
  input.enabled = false;
  input.clear();
  els.gameView.hidden = true;
  els.menuView.hidden = false;
  els.successOverlay.hidden = true;
  els.options.hidden = true;
  const progress = storage.loadProgress(currentVehicle().id);
  const wasMenu = !els.menuView.hidden && els.track.childElementCount > 0;
  const keepScroll = els.track.scrollLeft;
  renderVehicleList();
  buildGroupCards(els.track, GROUPS, SCENARIOS, progress);
  if (wasMenu) els.track.scrollLeft = keepScroll;
  if (group) {
    buildLevelCards(els.levelGrid, group, SCENARIOS, progress);
    $('#group-title').textContent = group.title;
    $('#group-desc').textContent = group.description;
    const dots = els.track.querySelector(`.stack[data-group="${group.id}"] .progress-dots`);
    $('#group-progress').innerHTML = dots ? dots.innerHTML : '';
    document.title = `${group.title} · Parking Trainer`;
  } else {
    document.title = 'Parking Trainer';
  }
  els.groupOverlay.hidden = !group;
  document.body.classList.toggle('modal-open', !!group);
  renderSampleList(progress);
  renderCustomList(progress);
  if (scrollCustom) {
    requestAnimationFrame(() => $('#custom-section').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  const rs = resumeId && findScenario(resumeId);
  els.resume.hidden = !rs;
  if (rs) {
    els.resume.href = `#/play/${rs.id}`;
    $('#resume-title').textContent = rs.title;
  }
  els.summary.textContent = progressSummary(SCENARIOS, progress);
  if (!wasMenu && group) {
    // Arriving from a game or a link: bring the group's stack into view behind the pop-up.
    const stack = els.track.querySelector(`.stack[data-group="${group.id}"]`);
    if (stack) els.track.scrollLeft = stack.offsetLeft - els.track.offsetLeft - 8;
  }
  requestAnimationFrame(() => {
    renderThumbnails(els.track, SCENARIOS);
    if (group) {
      renderThumbnails(els.levelGrid, SCENARIOS);
      els.levelGrid.scrollTop = 0;
    }
  });
}

function showGame(id) {
  closeEditor();
  const s = findScenario(id);
  current = s;
  els.menuView.hidden = true;
  els.gameView.hidden = false;
  $('#btn-edit').hidden = !isCustom(s) || isSample(s);
  els.successOverlay.hidden = true;
  els.options.hidden = true;
  els.groupOverlay.hidden = true;
  document.body.classList.remove('modal-open');
  els.title.textContent = s.title;
  $('#hud-vehicle').textContent = `${currentVehicle().label} · ${currentVehicle().ref}`;
  document.title = `${s.title} · Parking Trainer`;
  input.enabled = true;
  const resuming = resumeId === id && game.scenario === s && game.state === 'playing';
  resumeId = null;
  if (!resuming) game.load(s, settings);
  syncOptions();
  game.start();
  if (resuming) return;
  const keys = settings.touch ? '' : ' · Arrows: drive & steer · R: restart';
  toast(`${s.description} Par: ${s.par} reversal${s.par === 1 ? '' : 's'}, no crashes.${keys}`);
}

function showEditor(id) {
  let level = null;
  if (id === 'new') {
    level = newCustomLevel();
    saveDraft(level); // so a refresh keeps the same level instead of a fresh one
    // Swap #/editor/new for #/editor/<id> in place, then render that route.
    history.replaceState({ chain: ['#/', `#/editor/${level.id}`] }, '', `#/editor/${level.id}`);
    id = level.id;
  } else {
    level = getCustomLevel(id) || loadDraft(id)?.level || null;
  }
  if (!level) { nav('#/custom'); return; }
  if (current) resumeId = game.state === 'playing' ? current.id : null;
  current = null;
  sound.setActive(false);
  game.stop();
  input.enabled = false;
  input.clear();
  els.menuView.hidden = true;
  els.gameView.hidden = true;
  els.successOverlay.hidden = true;
  els.groupOverlay.hidden = true;
  document.body.classList.remove('modal-open');
  els.editorView.hidden = false;
  document.title = `Edit “${level.name}” · Parking Trainer`;
  closeEditor();
  els.editorView.hidden = false;
  editorInstance = mountEditor(els.editorView, {
    level,
    onBack: () => nav('#/custom'),
    onPlay: (levelId) => nav(`#/play/${levelId}`),
    onSaved: () => customScenarioCache.delete(level.id),
  });
}

// ------------------------------------------------------------ history
//
// The browser history always mirrors the hierarchy: main menu → group → level. Every entry stores
// its chain of ancestors; navigating goes back to the deepest entry shared with the target and
// pushes only what is missing, so the Back button always moves one level "up" and then leaves.

/** Hashes from the main menu down to `hash`, e.g. ['#/', '#/group/parallel', '#/play/parallel-easy']. */
function chainFor(hash) {
  const p = hash.match(/^#\/play\/([\w-]+)/), g = hash.match(/^#\/group\/([\w-]+)/);
  const ed = hash.match(/^#\/editor\/([\w-]+)/);
  if (p && getScenario(p[1])) return ['#/', `#/group/${getScenario(p[1]).group}`, `#/play/${p[1]}`];
  if (p && sampleScenario(p[1])) return ['#/', '#/custom', `#/play/${p[1]}`];
  if (p && customScenario(p[1])) return ['#/', `#/editor/${p[1]}`, `#/play/${p[1]}`];
  if (ed) return ['#/', `#/editor/${ed[1]}`];
  if (g && getGroup(g[1])) return ['#/', `#/group/${g[1]}`];
  if (hash === '#/custom') return ['#/', '#/custom'];
  return ['#/'];
}

/** Write history entries for target[from..]; the first one replaces the current entry if asked. */
function writeEntries(target, from, replaceFirst) {
  for (let i = from; i < target.length; i++) {
    const state = { chain: target.slice(0, i + 1) };
    if (i === from && replaceFirst) history.replaceState(state, '', target[i]);
    else history.pushState(state, '', target[i]);
  }
}

let pending = null; // entries to write once an asynchronous history.go() has landed

function nav(hash) {
  const target = chainFor(hash);
  const cur = history.state?.chain || chainFor(location.hash);
  let k = 0;
  while (k < cur.length && k < target.length && cur[k] === target[k]) k++;
  const back = cur.length - k;
  if (back === 0) {                      // going deeper: push
    writeEntries(target, k, false);
    route();
  } else if (k === target.length) {      // going up: just go back
    history.go(-back);                   // → popstate → route()
  } else if (back === 1) {               // sideways at the same depth: replace
    writeEntries(target, k, true);
    route();
  } else {                               // up and then down another branch
    pending = { target, k };
    history.go(-(back - 1));
  }
}

window.addEventListener('popstate', () => {
  if (pending) {
    writeEntries(pending.target, pending.k, true);
    pending = null;
  } else if (!history.state?.chain) {
    // A hash typed into the address bar: give the new entry its chain.
    history.replaceState({ chain: chainFor(location.hash) }, '', location.hash || '#/');
  }
  route();
});

// In-app links (cards, back arrows, resume button) navigate through nav(); a modified click
// (new tab / window) is left to the browser.
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  nav(a.getAttribute('href'));
});

function route() {
  const play = location.hash.match(/^#\/play\/([\w-]+)/);
  const grp = location.hash.match(/^#\/group\/([\w-]+)/);
  const ed = location.hash.match(/^#\/editor\/([\w-]+)/);
  if (play && findScenario(play[1])) {
    showGame(play[1]);
  } else if (ed) {
    showEditor(ed[1]);
  } else if (grp && getGroup(grp[1])) {
    showMenu(getGroup(grp[1]));
  } else if (location.hash === '#/custom') {
    showMenu(null, { scrollCustom: true });
  } else {
    if (location.hash !== '#/') history.replaceState({ chain: ['#/'] }, '', '#/');
    showMenu();
  }
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  if (!current) {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      renderThumbnails(els.track, SCENARIOS);
      if (!els.groupOverlay.hidden) renderThumbnails(els.levelGrid, SCENARIOS);
    }, 150);
  }
});

// On first load (including a shared deep link) lay down the full chain, so Back from a level goes
// to its group, then the main menu, then out of the site. A reload keeps the existing entries.
{
  const target = chainFor(location.hash);
  const st = history.state?.chain;
  if (!st || st.join() !== target.join()) writeEntries(target, 0, true);
}
route();
