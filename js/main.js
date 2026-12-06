// Starts the app, switches modes, handles shortcuts and saves settings.
// Each mode lives in its own file in modes/ and keeps its own points.

import {
  APP_NAME, MODES, MODE_NAMES, STORAGE_KEY, THEME_NAMES, POINT_COLORS, POINT_COLOR_NAMES, BACKGROUNDS, BACKGROUND_NAMES,
  SPEEDS, GRID_NAMES, FOUR_QUADRANT_MODES,
} from './config.js';
import { h, segmented, initSegmented, isTyping, fitWidth, FIT_LINES } from './ui.js';
import { seeded } from './math.js';
import { createStage } from './stage.js';
import { STORIES, storiesFor } from './stories.js';
import { onPlay, togglePause, setInstant, reducedMotion, isPlaying } from './anim.js';
import * as sound from './sound.js';
import { createPlotMode } from './modes/plot.js';
import { createPatternsMode } from './modes/patterns.js';
import { createSolveMode, createTimer } from './modes/solve.js';
import { createFindMode } from './modes/find.js';
import { createMissingMode } from './modes/missing.js';
import { createLinePlotMode } from './modes/lineplot.js';

const params = new URLSearchParams(location.search);
// `?seed=7` makes every random choice (points, rules, data) repeat exactly, for checks.
if (params.has('seed')) Math.random = seeded(Number(params.get('seed')) || 1);
// `?worst` fills every mode with its largest numbers, to check the layout holds.
const WORST = params.has('worst');
// `?fast` makes every animation instant, for checks.
const FAST = params.has('fast');
if (FAST) {
  setInstant(true);
  sound.setQuiet(true);
  document.documentElement.classList.add('instant');
}

const SAVED_DEFAULTS = {
  theme: 'dark', background: 'glow', pointColors: 'pearl', speed: 'normal', muted: false, showTimer: true,
  labels: 'all', guides: 'keep', gridLines: 'medium', quadrants: 1,
  grids: { plot: '10', find: '10' }, patternsScale: 'same', mode: 'plot', story: false,
  stories: { plot: 'map', patterns: 'earning', solve: 'map', missing: 'earning', lineplot: 'beakers' },
};
// What Reset settings puts back (the mode stays)
const RESETTABLE = ['theme', 'background', 'pointColors', 'speed', 'muted', 'showTimer', 'labels', 'guides', 'gridLines', 'quadrants'];

function loadSettings() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') ?? {};
  } catch {
    saved = {};
  }
  const s = { ...SAVED_DEFAULTS, ...saved };
  s.grids = { ...SAVED_DEFAULTS.grids, ...(saved.grids ?? {}) };
  s.stories = { ...SAVED_DEFAULTS.stories, ...(saved.stories ?? {}) };
  if (!THEME_NAMES.includes(s.theme)) s.theme = 'dark';
  if (!BACKGROUNDS[s.background]) s.background = 'glow';
  if (!POINT_COLORS[s.pointColors]) s.pointColors = 'pearl';
  if (!SPEEDS[s.speed]) s.speed = 'normal';
  if (!MODES.includes(s.mode)) s.mode = 'plot';
  if (!['all', 'newest', 'hide'].includes(s.labels)) s.labels = 'all';
  if (!['keep', 'fade'].includes(s.guides)) s.guides = 'keep';
  if (!['thin', 'medium', 'thick'].includes(s.gridLines)) s.gridLines = 'medium';
  s.quadrants = s.quadrants === 4 ? 4 : 1;
  s.muted = s.muted === true;
  s.story = s.story === true;
  s.showTimer = s.showTimer !== false;
  if (!['same', 'fit'].includes(s.patternsScale)) s.patternsScale = 'same';
  for (const [mode, grid] of Object.entries(s.grids)) if (!GRID_NAMES.includes(String(grid))) s.grids[mode] = '10';
  for (const [mode, name] of Object.entries(s.stories)) if (!storiesFor(mode).includes(name)) s.stories[mode] = storiesFor(mode)[0];
  return s;
}

const settings = loadSettings();
function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private windows can refuse storage; the app works the same without it.
  }
}

// Options in the address, for checks and screenshots
if (THEME_NAMES.includes(params.get('theme'))) settings.theme = params.get('theme');
if (params.has('story')) settings.story = params.get('story') !== '0';
if (params.get('quadrants') === '4' || params.get('quadrants') === '1') settings.quadrants = Number(params.get('quadrants'));
if (['all', 'newest', 'hide'].includes(params.get('labels'))) settings.labels = params.get('labels');
if (BACKGROUNDS[params.get('bg')]) settings.background = params.get('bg');

document.title = APP_NAME;
document.getElementById('app-name').textContent = APP_NAME;

// ---------- Light or dark, background and point colors ----------

const root = document.documentElement;
function paintPage() {
  root.dataset.theme = settings.theme;
  const bg = BACKGROUNDS[settings.background][settings.theme];
  const pc = POINT_COLORS[settings.pointColors][settings.theme];
  const vars = { '--bg': bg.bg, '--bg-2': bg.bg2, '--glow-1': bg.glow, '--point': pc.fill, '--point-glow': pc.glow };
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  for (const item of paletteItems) item.querySelector('.pal-dot').style.background = POINT_COLORS[item.dataset.value][settings.theme].fill;
  for (const item of bgItems) item.querySelector('.bg-tile').style.background = bgPreview(item.dataset.value);
}
function bgPreview(name) {
  const c = BACKGROUNDS[name][settings.theme];
  return `radial-gradient(ellipse 60% 60% at 50% 55%, ${c.glow}, transparent 80%), linear-gradient(180deg, ${c.bg}, ${c.bg2})`;
}
// A new look crossfades the whole window
function smoothly(change) {
  if (document.startViewTransition && !reducedMotion() && root.classList.contains('ready')) document.startViewTransition(change);
  else change();
}

const themeBtn = document.getElementById('theme');
let lookSeg = null;
function showTheme() {
  const next = settings.theme === 'dark' ? 'Light mode' : 'Dark mode';
  themeBtn.setAttribute('aria-label', next);
  themeBtn.title = `${next} (D)`;
  if (lookSeg && lookSeg.value !== settings.theme) lookSeg.set(settings.theme);
}
function setTheme(next) {
  settings.theme = next;
  saveSettings();
  smoothly(() => {
    paintPage();
    showTheme();
  });
}
themeBtn.addEventListener('click', () => setTheme(settings.theme === 'dark' ? 'light' : 'dark'));

const choice = (value, name, mark, role = 'menuitemradio') => h('button', { class: 'pal-btn', role, 'data-value': value, 'aria-checked': 'false' },
  h('span', { class: mark, 'aria-hidden': 'true' }), h('span', {}, name));

const paletteBtn = document.getElementById('palette-btn');
const paletteMenu = document.getElementById('palette-menu');
const menuItems = POINT_COLOR_NAMES.map((name) => {
  const item = choice(name, POINT_COLORS[name].name, 'pal-dot');
  item.addEventListener('click', () => setPointColors(name));
  return item;
});
paletteMenu.append(...menuItems);
const settingsPalettes = POINT_COLOR_NAMES.map((name) => {
  const item = choice(name, POINT_COLORS[name].name, 'pal-dot', 'radio');
  item.addEventListener('click', () => setPointColors(name));
  return item;
});
const paletteItems = [...menuItems, ...settingsPalettes];
const bgItems = BACKGROUND_NAMES.map((name) => {
  const item = choice(name, BACKGROUNDS[name].name, 'bg-tile', 'radio');
  item.addEventListener('click', () => setBackground(name));
  return item;
});

function setPointColors(next) {
  settings.pointColors = next;
  saveSettings();
  for (const item of paletteItems) item.setAttribute('aria-checked', String(item.dataset.value === next));
  smoothly(paintPage);
}
function setBackground(next) {
  settings.background = next;
  saveSettings();
  for (const item of bgItems) item.setAttribute('aria-checked', String(item.dataset.value === next));
  smoothly(paintPage);
}

// Popover menus (point colors, stories): Escape, a click outside or the button closes them
function makePopover(btn, menu, items) {
  let timer = null;
  const api = {
    get open() { return !menu.hidden; },
    toggle(open = menu.hidden) {
      clearTimeout(timer);
      btn.setAttribute('aria-expanded', String(open));
      if (open) {
        menu.hidden = false;
        requestAnimationFrame(() => menu.classList.add('is-open'));
        const list = items();
        (list.find((i) => i.getAttribute('aria-checked') === 'true') ?? list[0])?.focus({ preventScroll: true });
      } else {
        menu.classList.remove('is-open');
        timer = setTimeout(() => { menu.hidden = true; }, 160);
      }
    },
  };
  btn.addEventListener('click', () => api.toggle());
  document.addEventListener('pointerdown', (event) => {
    if (!menu.hidden && !menu.contains(event.target) && !btn.contains(event.target)) api.toggle(false);
  });
  menu.addEventListener('keydown', (event) => {
    const list = items();
    const i = list.indexOf(document.activeElement);
    const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move && i >= 0) {
      event.preventDefault();
      event.stopPropagation();
      list[(i + move + list.length) % list.length].focus();
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      api.toggle(false);
      btn.focus();
    }
  });
  return api;
}
const paletteMenuApi = makePopover(paletteBtn, paletteMenu, () => menuItems);

// ---------- Settings that show on the page ----------

function showClassSettings() {
  root.dataset.timer = settings.showTimer ? 'on' : 'off';
  root.dataset.labels = settings.labels;
  root.dataset.gridLines = settings.gridLines;
}
showClassSettings();

// ---------- Sound ----------

const mute = document.getElementById('mute');
let soundsSeg = null;
function showMute() {
  mute.setAttribute('aria-pressed', String(settings.muted));
  mute.setAttribute('aria-label', settings.muted ? 'Unmute' : 'Mute');
  mute.title = settings.muted ? 'Unmute (M)' : 'Mute (M)';
  const value = settings.muted ? 'off' : 'on';
  if (soundsSeg && soundsSeg.value !== value) soundsSeg.set(value);
}
function setMuted(muted) {
  settings.muted = muted;
  sound.setMuted(muted);
  showMute();
  saveSettings();
}
mute.addEventListener('click', () => setMuted(!settings.muted));
showMute();
sound.setMuted(settings.muted);
sound.unlock();

// ---------- Stage, Pause and the timer ----------

const stage = createStage({ svgEl: document.getElementById('stage-svg') });
if (params.has('debug')) window.stage = stage;

const pauseBtn = document.getElementById('pause');
onPlay(({ running, paused }) => {
  pauseBtn.disabled = !running;
  pauseBtn.classList.toggle('is-hidden', !running);
  pauseBtn.classList.toggle('is-paused', paused);
  pauseBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
  pauseBtn.title = paused ? 'Play (P)' : 'Pause (P)';
  sound.setPaused(paused);
});
pauseBtn.addEventListener('click', () => togglePause());

const timer = createTimer(document.getElementById('timer'));

// Speed, at the bottom of the left column
const speedSeg = segmented([['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']], settings.speed, (value) => {
  settings.speed = value;
  saveSettings();
}, { label: 'Speed' });
document.getElementById('speed-row').append(speedSeg.el);

// ---------- Modes ----------

const controlsHost = document.getElementById('controls');
const outputsHost = document.getElementById('outputs');
const modes = {};
const factories = {
  plot: createPlotMode,
  patterns: createPatternsMode,
  solve: createSolveMode,
  find: createFindMode,
  missing: createMissingMode,
  lineplot: createLinePlotMode,
};

function contextFor(name) {
  const controls = h('section', { class: 'mode-pane', 'data-mode': name });
  const out = h('section', { class: 'mode-pane', 'data-mode': name });
  controlsHost.append(controls);
  outputsHost.append(out);
  const ctx = {
    name,
    stage,
    layer: stage.layer(name),
    controls,
    out,
    timer,
    params,
    worst: WORST,
    speed: () => SPEEDS[settings.speed],
    settings,
    save: saveSettings,
    // Four quadrants only where the mode can show them, and not with a story
    quadrants: () => (FOUR_QUADRANT_MODES.includes(name) && !ctx.story() ? settings.quadrants : 1),
    story: () => (settings.story && storiesFor(name).length ? STORIES[settings.stories[name]] ?? null : null),
    fadeGuides: () => settings.guides === 'fade',
    grid: () => settings.grids[name] ?? '10',
    setGrid: (size) => {
      settings.grids[name] = String(size);
      saveSettings();
    },
    // The stage follows the mode's axes and titles
    syncStage: (animate = true) => {
      if (currentMode !== name) return;
      const story = ctx.story();
      const titles = story?.x ? { x: story.x.title, y: story.y.title } : null;
      if (modes[name].axes) stage.setAxes(modes[name].axes(), { titles: name === 'lineplot' ? null : titles, animate });
    },
    fit: () => out.querySelectorAll(FIT_LINES).forEach(fitWidth),
  };
  return ctx;
}

const tabsEl = document.getElementById('tabs');
for (const mode of MODES) tabsEl.append(h('button', { role: 'tab', 'data-value': mode, title: `${MODE_NAMES[mode]} (${MODES.indexOf(mode) + 1})` }, MODE_NAMES[mode]));

let currentMode = null;
for (const name of MODES) modes[name] = factories[name](contextFor(name));

const modeTabs = initSegmented(tabsEl, settings.mode, (mode) => setMode(mode));

function setMode(mode) {
  if (!MODES.includes(mode) || mode === currentMode) return;
  if (currentMode) modes[currentMode].leave?.();
  currentMode = mode;
  settings.mode = mode;
  saveSettings();
  document.body.dataset.mode = mode;
  if (modeTabs.value !== mode) modeTabs.set(mode);
  for (const pane of document.querySelectorAll('.mode-pane')) pane.classList.toggle('is-active', pane.dataset.mode === mode);
  stage.setPicker(null);
  stage.setNumbersHidden(false);
  stage.setGridShown(mode !== 'lineplot');
  stage.showLayer(mode);
  showStory();
  modes[mode].enter();
  requestAnimationFrame(fitMath);
}

// ---------- Story ----------

const storyBtn = document.getElementById('story');
const storyName = document.getElementById('story-name');
const storyMore = document.getElementById('story-more');
const storyMenu = document.getElementById('story-menu');
let storyItems = [];
const storyMenuApi = makePopover(storyMore, storyMenu, () => storyItems);

function showStory() {
  const list = storiesFor(currentMode);
  const has = list.length > 0;
  storyBtn.disabled = !has;
  storyMore.disabled = !has;
  const on = settings.story && has;
  storyBtn.setAttribute('aria-pressed', String(on));
  storyName.textContent = on ? STORIES[settings.stories[currentMode]].name : 'Story';
  storyBtn.title = has ? 'Story (J)' : 'Find has no story';
  storyItems = list.map((name) => {
    const item = h('button', { class: 'menu-item', role: 'menuitemradio', 'aria-checked': String(on && settings.stories[currentMode] === name) }, STORIES[name].name);
    item.addEventListener('click', () => {
      settings.stories[currentMode] = name;
      settings.story = true;
      saveSettings();
      storyMenuApi.toggle(false);
      showStory();
      modes[currentMode].onStory?.();
    });
    return item;
  });
  storyMenu.replaceChildren(...storyItems);
}
function setStory(on) {
  if (!storiesFor(currentMode).length) return;
  settings.story = on;
  saveSettings();
  showStory();
  modes[currentMode].onStory?.();
}
storyBtn.addEventListener('click', () => setStory(!settings.story));

// ---------- Shortcut sheet and Settings ----------

function makeSheet(el, { onOpen } = {}) {
  let t = null;
  let open = false;
  let returnTo = null;
  function toggle(next = !open) {
    if (next === open) return;
    clearTimeout(t);
    open = next;
    if (open) {
      returnTo = document.activeElement;
      el.hidden = false;
      onOpen?.();
      requestAnimationFrame(() => el.classList.add('is-open'));
    } else {
      el.classList.remove('is-open');
      t = setTimeout(() => { el.hidden = true; }, 160);
      if (el.contains(document.activeElement)) (returnTo ?? document.body).focus?.({ preventScroll: true });
    }
  }
  el.addEventListener('click', (event) => {
    if (!event.target.closest('.sheet-card') || event.target.closest('[data-close]')) toggle(false);
  });
  return { toggle, get open() { return open; } };
}

const sheet = makeSheet(document.getElementById('sheet'));
const settingsEl = document.getElementById('settings');
const settingsSheet = makeSheet(settingsEl, {
  onOpen() {
    requestAnimationFrame(() => settingsEl.querySelector('[data-close]').focus({ preventScroll: true }));
    for (const s of allSegs) s.place(false);
  },
});
document.getElementById('settings-btn').addEventListener('click', () => settingsSheet.toggle(true));

const allSegs = [];
const setRow = (label, options, value, onChange) => {
  const seg = segmented(options, value, onChange, { label });
  allSegs.push(seg);
  return { el: h('div', { class: 'set-row' }, h('span', { class: 'set-label' }, label), seg.el), seg };
};
const setBlock = (label, items) => h('div', { class: 'set-block' },
  h('span', { class: 'set-label' }, label),
  h('div', { class: 'choices', role: 'radiogroup', 'aria-label': label }, ...items));

const look = setRow('Light or dark', [['dark', 'Dark'], ['light', 'Light']], settings.theme, (v) => setTheme(v));
lookSeg = look.seg;
document.getElementById('set-look').append(
  look.el,
  setBlock('Background', bgItems),
  setBlock('Point colors', settingsPalettes),
);

const quadRow = setRow('Quadrants', [['1', 'First only'], ['4', 'All four']], String(settings.quadrants), (v) => {
  settings.quadrants = Number(v);
  saveSettings();
  for (const mode of FOUR_QUADRANT_MODES) modes[mode].onQuadrants?.();
});
const timerRow = setRow('Timer in Solve', [['on', 'Show'], ['off', 'Hide']], settings.showTimer ? 'on' : 'off', (v) => {
  settings.showTimer = v === 'on';
  if (!settings.showTimer) timer.stop();
  saveSettings();
  showClassSettings();
});
const labelsRow = setRow('Point labels', [['all', 'All'], ['newest', 'Newest only'], ['hide', 'Hide']], settings.labels, (v) => {
  settings.labels = v;
  saveSettings();
  showClassSettings();
  stage.relayout();
});
const guidesRow = setRow('Guides', [['keep', 'Keep'], ['fade', 'Fade']], settings.guides, (v) => setGuides(v));
const linesRow = setRow('Grid lines', [['thin', 'Thin'], ['medium', 'Medium'], ['thick', 'Thick']], settings.gridLines, (v) => {
  settings.gridLines = v;
  saveSettings();
  showClassSettings();
});
soundsSeg = null;
const soundsRow = setRow('Sounds', [['on', 'On'], ['off', 'Off']], settings.muted ? 'off' : 'on', (v) => setMuted(v === 'off'));
soundsSeg = soundsRow.seg;
document.getElementById('set-class').append(quadRow.el, timerRow.el, labelsRow.el, guidesRow.el, linesRow.el, soundsRow.el);

function setGuides(v) {
  settings.guides = v;
  saveSettings();
  if (guidesRow.seg.value !== v) guidesRow.seg.set(v);
  for (const name of MODES) {
    const g = stage.layer(name).parts.guides;
    g.classList.toggle('is-faded', v === 'fade');
  }
}

for (const item of bgItems) item.setAttribute('aria-checked', String(item.dataset.value === settings.background));
for (const item of paletteItems) item.setAttribute('aria-checked', String(item.dataset.value === settings.pointColors));

document.getElementById('settings-reset').addEventListener('click', () => {
  const quadsBefore = settings.quadrants;
  for (const key of RESETTABLE) settings[key] = SAVED_DEFAULTS[key];
  speedSeg.set(settings.speed);
  setMuted(settings.muted);
  timerRow.seg.set('on');
  labelsRow.seg.set(settings.labels);
  guidesRow.seg.set(settings.guides);
  linesRow.seg.set(settings.gridLines);
  quadRow.seg.set(String(settings.quadrants));
  showClassSettings();
  stage.relayout();
  for (const item of bgItems) item.setAttribute('aria-checked', String(item.dataset.value === settings.background));
  for (const item of paletteItems) item.setAttribute('aria-checked', String(item.dataset.value === settings.pointColors));
  smoothly(() => {
    paintPage();
    showTheme();
  });
  saveSettings();
  if (quadsBefore !== settings.quadrants) for (const mode of FOUR_QUADRANT_MODES) modes[mode].onQuadrants?.();
});

// ---------- Keyboard ----------

document.addEventListener('keydown', (event) => {
  if (isTyping() || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (sheet.open) {
    if (key === '?' || key === '/' || key === 'Escape') sheet.toggle(false);
    event.preventDefault();
    return;
  }
  if (settingsSheet.open) {
    if (key === 'Escape') {
      settingsSheet.toggle(false);
      event.preventDefault();
    }
    return;
  }
  if ((key === ' ' || key === 'Enter') && event.target.closest?.('.popover')) return;
  if (key === 'Escape') {
    if (paletteMenuApi.open) paletteMenuApi.toggle(false);
    if (storyMenuApi.open) storyMenuApi.toggle(false);
    event.preventDefault();
    return;
  }
  const mode = modes[currentMode];
  const keys = mode.keys ?? {};
  let handled = true;
  if (/^[1-6]$/.test(key)) {
    setMode(MODES[Number(key) - 1]);
  } else if (key === ' ') {
    // Space always means the mode's main action, never "press the focused button"
    if (!event.repeat) keys[' ']?.();
  } else if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[key];
    if (keys.arrow) keys.arrow(dx, dy);
    else handled = false;
  } else if ('hrslzt'.includes(key) && key.length === 1) {
    if (!event.repeat && !(key === 't' && !settings.showTimer)) keys[key]?.();
  } else if (key === 'j') {
    setStory(!settings.story);
  } else if (key === 'p') {
    togglePause();
  } else if (key === 'g') {
    setGuides(settings.guides === 'keep' ? 'fade' : 'keep');
  } else if (key === 'c') {
    const i = POINT_COLOR_NAMES.indexOf(settings.pointColors);
    setPointColors(POINT_COLOR_NAMES[(i + (event.shiftKey ? -1 : 1) + POINT_COLOR_NAMES.length) % POINT_COLOR_NAMES.length]);
  } else if (key === 'd') {
    themeBtn.click();
  } else if (key === 'm') {
    mute.click();
  } else if (key === '?' || key === '/') {
    sheet.toggle(true);
  } else {
    handled = false;
  }
  if (handled) event.preventDefault();
});
// A focused button would otherwise click itself when Space comes back up
document.addEventListener('keyup', (event) => {
  if (event.key === ' ' && !isTyping() && !event.target.closest?.('.popover, #settings')) event.preventDefault();
});

// ---------- Start ----------

const fitMath = () => document.querySelectorAll(`.rail-right :is(${FIT_LINES})`).forEach(fitWidth);
new ResizeObserver(fitMath).observe(document.querySelector('.rail-right'));

paintPage();
showTheme();
setGuides(settings.guides);
setMode(MODES.includes(params.get('mode')) ? params.get('mode') : settings.mode);

Promise.race([
  document.fonts.load('400 15px Lexend').then(() => document.fonts.ready),
  new Promise((resolve) => setTimeout(resolve, 1500)),
]).then(() => requestAnimationFrame(() => {
  // Labels were measured before the font arrived; measure them again
  stage.remeasure();
  for (const name of MODES) modes[name].onFont?.();
  fitMath();
  root.classList.add('ready');
  if (params.has('debug')) window.app = { modes, settings, setMode, stage, isPlaying };
}));
