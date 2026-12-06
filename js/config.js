// Every name, limit, timing and color lives here, so a change starts in one place.

export const APP_NAME = 'Graph Builder';
// Saved in localStorage. Nothing else is stored.
export const STORAGE_KEY = 'graph-builder.settings';

// ---------- Motion: one easing curve and a small set of durations (ms) ----------

export const EASE = [0.22, 1, 0.36, 1];
export const DURATION = {
  ui: 150,        // buttons, panel crossfades
  small: 250,     // small changes: a label finding a new spot, a point fading
  move: 500,      // layout moves: the grid rescaling, a mode's grid easing in
  count: 400,     // numbers counting to a new value
};
export const SPEEDS = { slow: 2, normal: 1, fast: 0.4 }; // multiplies every animation time

// The walk: over x, then up y (seconds at Normal speed). See walkTimeline in math.js.
export const WALK = {
  start: 0.3,      // the dot appears at the origin with a pulse
  step: 0.25,      // one grid line
  minStep: 0.07,   // a long walk takes shorter steps, never shorter than this
  turn: 0.15,      // the pause where it turns from over to up
  land: 0.45,      // it settles on the point
  maxSeconds: 4,   // no walk takes longer than this at Normal speed
};
// A quick walk the known way (Missing's reveal), per step
export const QUICK_STEP = 0.06;

// The drop: two terms become one point (seconds at Normal speed)
export const DROP = {
  fly: 0.45,       // the numbers fly to their axes
  guide: 0.25,     // the guides shoot out from them
  land: 0.3,       // the dot settles where they cross
  fillMax: 8,      // a whole table of drops takes no longer than this
  fillGap: 0.25,   // time between drops in a fill, before it shrinks
};

// ---------- The grid ----------

// Grid sizes: the menu in the left column. `one` is the first quadrant, `four`
// is all four (Settings). line: a fine line every this many; label: a number
// every this many. Points sit on the lines.
export const GRIDS = {
  10: { one: { min: 0, max: 10, line: 1, label: 1 }, four: { min: -10, max: 10, line: 1, label: 2 } },
  12: { one: { min: 0, max: 12, line: 1, label: 1 }, four: { min: -12, max: 12, line: 1, label: 2 } },
  20: { one: { min: 0, max: 20, line: 1, label: 2 }, four: { min: -20, max: 20, line: 1, label: 5 } },
  50: { one: { min: 0, max: 50, line: 5, label: 5 }, four: { min: -50, max: 50, line: 5, label: 10 } },
  100: { one: { min: 0, max: 100, line: 10, label: 10 }, four: { min: -100, max: 100, line: 10, label: 20 } },
};
export const GRID_NAMES = ['10', '12', '20', '50', '100'];
// Patterns' and Story's own scales (sameAxes and fitAxis in math.js):
// at most this many numbers to an axis, and a fine line at every whole number
// while there are no more than this many (they stay at least 18 px apart).
export const MAX_AXIS_NUMBERS = 12;
export const MAX_FINE_LINES = 43;
export const NICE_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

export const MAX_POINTS = 30;      // past this, the oldest point fades out
export const ON_AXIS_SHARE = 0.2;  // about 1 in 5 random points sits on an axis

// ---------- Modes ----------

export const MODES = ['plot', 'patterns', 'solve', 'find', 'missing', 'lineplot']; // keys 1 to 6
export const MODE_NAMES = {
  plot: 'Plot', patterns: 'Patterns', solve: 'Solve', find: 'Find', missing: 'Missing', lineplot: 'Line plot',
};
// Modes that can show four quadrants (Settings). Patterns and Line plot stay
// in the first quadrant.
export const FOUR_QUADRANT_MODES = ['plot', 'solve', 'find', 'missing'];

export const DEFAULTS = {
  point: [3, 5],
  rules: { a: { start: 0, add: 3 }, b: { start: 0, add: 6 } },
  terms: 6,
  timer: 30,
  difficulty: 'ten',
};
export const PATTERN_LIMITS = { start: [0, 20], add: [1, 20], terms: [3, 10] };
export const RANDOM_TERM_MAX = 60; // Random rules keep every term at or under this

// Solve and Missing: random points. range: the grid size they use.
export const DIFFICULTY = {
  ten: { label: '0 to 10', grid: '10' },
  two: { label: 'Count by 2', grid: '20', step: 2 },
  five: { label: 'Count by 5', grid: '50', step: 5 },
  mixed: { label: 'Mixed' },
};

export const TIMER_CHOICES = [15, 30, 60];
export const TIMER_TICKS = 5; // a soft tick in each of the last 5 seconds

// Line plot
export const LINEPLOT = {
  count: [6, 12],       // random data sets have this many values
  plotGap: 0.32,        // seconds between X's as they fly down, before it shrinks
  plotMax: 6,           // the whole plot takes no longer than this
  shareMax: 8,          // the share-out takes no longer than this
  maxX: 14,             // tallest stack the stage makes room for
  typedMax: 30,         // typed-in data: at most this many values (a class)
  typedSpan: 5,         // and the biggest at most this much more than the smallest
  typedTop: 100,        // and nothing bigger than this
};
export const MARKS = { 2: 'Halves', 4: 'Quarters', 8: 'Eighths' };
export const STEP_WORDS = { 1: ['whole', 'wholes'], 2: ['half', 'halves'], 4: ['quarter', 'quarters'], 8: ['eighth', 'eighths'] };

// ---------- Sound ----------

export const MAX_CLICKS_PER_SECOND = 12;

// ---------- Colors ----------
// The x and y colors, the accent and the highlighter are in css/styles.css
// (they never change). These are the ones Settings can change.

export const THEME_NAMES = ['dark', 'light'];

// Point colors: a dot and its soft glow. None is orange, blue or gold, so a
// point never looks like an x number, a y number or the highlighter.
export const POINT_COLORS = {
  pearl: { name: 'Pearl', dark: { fill: '#F4F1FF', glow: 'rgba(176, 140, 255, 0.55)' }, light: { fill: '#1B2A41', glow: 'rgba(27, 42, 65, 0)' } },
  mint: { name: 'Mint', dark: { fill: '#7CF5C8', glow: 'rgba(40, 220, 170, 0.5)' }, light: { fill: '#0F766E', glow: 'rgba(15, 118, 110, 0)' } },
  grape: { name: 'Grape', dark: { fill: '#CDB0FF', glow: 'rgba(150, 100, 255, 0.6)' }, light: { fill: '#6D28D9', glow: 'rgba(109, 40, 217, 0)' } },
  lime: { name: 'Lime', dark: { fill: '#C9F57E', glow: 'rgba(150, 230, 80, 0.45)' }, light: { fill: '#4D7C0F', glow: 'rgba(77, 124, 15, 0)' } },
};
export const POINT_COLOR_NAMES = Object.keys(POINT_COLORS);

// Backgrounds behind everything: a dark and a light version of each. bg is
// the top of the page, bg2 the bottom (and the panels), glow the soft light
// behind the stage. (No graph paper: it would fight with the stage's grid.)
export const BACKGROUNDS = {
  glow: {
    name: 'Glow',
    dark: { bg: '#07090F', bg2: '#0E1221', glow: 'rgba(78, 98, 255, 0.17)' },
    light: { bg: '#F7F4EC', bg2: '#F2EEE4', glow: 'rgba(27, 42, 65, 0.04)' },
  },
  plain: {
    name: 'Plain',
    dark: { bg: '#0B0D13', bg2: '#0B0D13', glow: 'transparent' },
    light: { bg: '#F8F7F3', bg2: '#F8F7F3', glow: 'transparent' },
  },
  ocean: {
    name: 'Ocean',
    dark: { bg: '#03101A', bg2: '#0A2536', glow: 'rgba(40, 170, 230, 0.16)' },
    light: { bg: '#EFF6F8', bg2: '#DCEBF1', glow: 'rgba(30, 120, 170, 0.06)' },
  },
  dusk: {
    name: 'Dusk',
    dark: { bg: '#0E0816', bg2: '#25112C', glow: 'rgba(255, 110, 170, 0.13)' },
    light: { bg: '#FAF1F2', bg2: '#F0DFE7', glow: 'rgba(190, 60, 120, 0.05)' },
  },
  forest: {
    name: 'Forest',
    dark: { bg: '#050F0B', bg2: '#0D2419', glow: 'rgba(70, 210, 140, 0.13)' },
    light: { bg: '#F2F6EE', bg2: '#E1EBDA', glow: 'rgba(40, 120, 60, 0.05)' },
  },
};
export const BACKGROUND_NAMES = Object.keys(BACKGROUNDS);
