// The stage: one SVG drawing of the coordinate grid. Axes in their colors,
// fine grid lines, numbers outside the grid (on it, with four quadrants), and
// a layer per mode for its points, labels, guides and lines. Changing the
// grid eases it to its new scale, with points gliding to their new places.
//
// Coordinates: the SVG's user units are the stage's CSS pixels. A grid
// point (x, y) is at X(x), Y(y). u is one design pixel (1 px at 1920 × 1080).

import { svg as S } from './ui.js';
import { DURATION, MAX_POINTS } from './config.js';
import { tween, lerp, reducedMotion } from './anim.js';
import { axisValues, formatNumber, onGrid } from './math.js';

const PAUSE_ROOM = 64; // design px under the grid for the Pause button

export const PLACE_ICONS = {
  home: '<path d="M4 11.5L12 5l8 6.5M6.5 9.8V19h11V9.8M10 19v-5h4v5"/>',
  school: '<path d="M4 19.5h16M5.5 19.5v-8L12 7.6l6.5 3.9v8M12 7.6V3.5h4.2v2.4H12M10.2 19.5v-4h3.6v4"/>',
  library: '<path d="M4.5 5.5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2h-6zM19.5 5.5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z"/>',
  park: '<circle cx="12" cy="9" r="5.2"/><path d="M12 20.5v-6.2M12 16l-2.6-2"/>',
  store: '<path d="M3.5 5h2.3l2.3 10h9.4l1.9-7.2H6.7"/><circle class="solid" cx="9.6" cy="19" r="1.5"/><circle class="solid" cx="16" cy="19" r="1.5"/>',
  pool: '<path d="M3 16c1.5 0 1.5 1.1 3 1.1s1.5-1.1 3-1.1 1.5 1.1 3 1.1 1.5-1.1 3-1.1 1.5 1.1 3 1.1 1.5-1.1 3-1.1M8 13.5V5.6a1.6 1.6 0 0 1 3.2 0M13.8 13.5V5.6a1.6 1.6 0 0 1 3.2 0M8 8.4h5.8M8 11.3h5.8"/>',
};

export function createStage({ svgEl }) {
  const root = svgEl;
  let W = 800;
  let H = 800;
  let u = 1;

  // ---------- Fixed parts ----------

  const clipRect = S('rect');
  root.append(S('defs', {},
    S('radialGradient', { id: 'glow-point' },
      S('stop', { offset: '0%', style: 'stop-color: var(--point-glow)' }),
      S('stop', { offset: '100%', style: 'stop-color: var(--point-glow); stop-opacity: 0' })),
    S('radialGradient', { id: 'glow-accent' },
      S('stop', { offset: '0%', style: 'stop-color: var(--accent); stop-opacity: 0.5' }),
      S('stop', { offset: '100%', style: 'stop-color: var(--accent); stop-opacity: 0' })),
    S('clipPath', { id: 'grid-clip' }, clipRect)));

  const gridLines = S('g', { class: 'grid-lines' });
  const axisXLine = S('line', { class: 'axis-line' });
  const axisYLine = S('line', { class: 'axis-line' });
  const arrows = { xr: S('path', { class: 'arrow' }), xl: S('path', { class: 'arrow' }), yu: S('path', { class: 'arrow' }), yd: S('path', { class: 'arrow' }) };
  const letterX = S('text', { class: 'axis-letter', 'text-anchor': 'start' }, 'x');
  const letterY = S('text', { class: 'axis-letter', 'text-anchor': 'middle' }, 'y');
  const axisX = S('g', { class: 'axis-x' }, axisXLine, arrows.xr, arrows.xl, letterX);
  const axisY = S('g', { class: 'axis-y' }, axisYLine, arrows.yu, arrows.yd, letterY);
  const numbers = S('g', { class: 'numbers' });
  const zero = S('text', { class: 'axis-num zero', 'text-anchor': 'end' }, '0');
  const titleX = S('text', { class: 'axis-title x', 'text-anchor': 'middle' });
  const titleY = S('text', { class: 'axis-title y', 'text-anchor': 'middle' });
  // Each layer's guides sit under the axes and their numbers, so a dashed
  // guide never runs through a number
  const guidesHost = S('g', { class: 'guides-host' });
  const gridwrap = S('g', { class: 'gridwrap' }, gridLines, guidesHost, axisX, axisY, numbers, zero, titleX, titleY);
  const layersEl = S('g', { class: 'layers' });
  root.append(gridwrap, layersEl);

  // ---------- The view: where the grid is, and its scale ----------

  let axes = { x: { min: 0, max: 10, line: 1, label: 1 }, y: { min: 0, max: 10, line: 1, label: 1 } };
  let prevAxes = null;
  let titles = null;
  let view = null;    // { x: {min, max}, y: {min, max}, frame: {left, top, size} } on screen now
  let fromView = null;
  let targetView = null;
  let mix = 1;        // progress of a rescale, 0..1
  let rescale = null;

  function measure() {
    const r = root.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    u = Math.min(innerWidth / 1920, innerHeight / 1080);
    root.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  const isFour = (a) => a.x.min < 0 || a.y.min < 0;

  function frameFor(a, t) {
    const four = isFour(a);
    const padL = (four ? 44 : 86) * u + (t ? 46 * u : 0);
    const padR = 56 * u;
    const padT = 46 * u;
    const padB = (four ? 46 : 58) * u + (t ? 46 * u : 0) + PAUSE_ROOM * u;
    const availW = W - padL - padR;
    const availH = H - padT - padB;
    const size = Math.max(60, Math.min(availW, availH));
    return { left: padL + (availW - size) / 2, top: padT + Math.max(0, (availH - size) / 2), size };
  }

  const viewFor = (a, t) => ({ x: { min: a.x.min, max: a.x.max }, y: { min: a.y.min, max: a.y.max }, frame: frameFor(a, t) });

  function mixView(a, b, t) {
    const m = (p, q) => ({ min: lerp(p.min, q.min, t), max: lerp(p.max, q.max, t) });
    return {
      x: m(a.x, b.x),
      y: m(a.y, b.y),
      frame: { left: lerp(a.frame.left, b.frame.left, t), top: lerp(a.frame.top, b.frame.top, t), size: lerp(a.frame.size, b.frame.size, t) },
    };
  }

  const X = (v, vw = view) => vw.frame.left + ((v - vw.x.min) / (vw.x.max - vw.x.min)) * vw.frame.size;
  const Y = (v, vw = view) => vw.frame.top + vw.frame.size - ((v - vw.y.min) / (vw.y.max - vw.y.min)) * vw.frame.size;
  const clampTo = (v, r) => Math.min(r.max, Math.max(r.min, v));
  // Where the axes cross (the origin, or the nearest corner when 0 is off the grid)
  const axisXAt = (vw = view) => Y(clampTo(0, vw.y), vw);
  const axisYAt = (vw = view) => X(clampTo(0, vw.x), vw);

  // ---------- Drawing the grid ----------

  const lineEls = new Map();
  const numEls = new Map();
  const arrowPath = (x, y, dir) => {
    const L = 15 * u;
    const w = 8 * u;
    const [dx, dy] = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] }[dir];
    const bx = x - dx * L;
    const by = y - dy * L;
    return `M${x},${y}L${bx - dy * w},${by + dx * w}L${bx + dy * w},${by - dx * w}Z`;
  };

  function drawGrid() {
    const vw = view;
    const { left, top, size } = vw.frame;
    const right = left + size;
    const bottom = top + size;
    const four = isFour(axes);
    gridwrap.classList.toggle('is-four', four);
    clipRect.setAttribute('x', left);
    clipRect.setAttribute('y', top);
    clipRect.setAttribute('width', size);
    clipRect.setAttribute('height', size);

    // Fine lines: the old scale's fade out while the new one's fade in
    const seen = new Set();
    for (const dir of ['x', 'y']) {
      const b = axes[dir];
      const a = prevAxes?.[dir];
      const inB = new Set(axisValues(b));
      const inA = a && mix < 1 ? new Set(axisValues(a)) : new Set();
      const range = vw[dir];
      const eps = (range.max - range.min) * 1e-6;
      for (const v of new Set([...inA, ...inB])) {
        if (v < range.min - eps || v > range.max + eps) continue;
        const op = inB.has(v) ? (inA.size && !inA.has(v) ? mix : 1) : 1 - mix;
        if (op <= 0.001) continue;
        const key = `${dir}${v}`;
        seen.add(key);
        let el = lineEls.get(key);
        if (!el) {
          el = S('line', { class: 'grid-line' });
          lineEls.set(key, el);
          gridLines.append(el);
        }
        const major = Math.abs(v / b.label - Math.round(v / b.label)) < 1e-9 && b.label !== b.line;
        el.classList.toggle('major', major);
        if (dir === 'x') {
          const px = X(v);
          el.setAttribute('x1', px); el.setAttribute('x2', px);
          el.setAttribute('y1', top); el.setAttribute('y2', bottom);
        } else {
          const py = Y(v);
          el.setAttribute('y1', py); el.setAttribute('y2', py);
          el.setAttribute('x1', left); el.setAttribute('x2', right);
        }
        el.style.opacity = op >= 0.999 ? '' : String(op);
      }
    }
    for (const [key, el] of lineEls) {
      if (!seen.has(key)) {
        el.remove();
        lineEls.delete(key);
      }
    }

    // Axes: bright lines with an arrowhead and a letter at the far end (both
    // ends with four quadrants)
    const ax = axisXAt(vw);
    const ay = axisYAt(vw);
    const ext = 30 * u;
    const neg = vw.x.min < -1e-9;
    const negY = vw.y.min < -1e-9;
    axisXLine.setAttribute('x1', neg ? left - ext + 4 * u : ay);
    axisXLine.setAttribute('x2', right + ext - 4 * u);
    axisXLine.setAttribute('y1', ax); axisXLine.setAttribute('y2', ax);
    arrows.xr.setAttribute('d', arrowPath(right + ext, ax, 'r'));
    arrows.xl.setAttribute('d', neg ? arrowPath(left - ext, ax, 'l') : '');
    letterX.setAttribute('x', right + ext + 10 * u);
    letterX.setAttribute('y', ax + 10 * u);
    axisYLine.setAttribute('y1', negY ? bottom + ext - 4 * u : ax);
    axisYLine.setAttribute('y2', top - ext + 4 * u);
    axisYLine.setAttribute('x1', ay); axisYLine.setAttribute('x2', ay);
    arrows.yu.setAttribute('d', arrowPath(ay, top - ext, 'u'));
    arrows.yd.setAttribute('d', negY ? arrowPath(ay, bottom + ext, 'd') : '');
    letterY.setAttribute('x', ay);
    letterY.setAttribute('y', top - ext - 12 * u);

    // Numbers: outside the grid in the first quadrant, beside the axes with four
    const fs = 26 * u;
    const seenN = new Set();
    for (const dir of ['x', 'y']) {
      const b = axes[dir];
      const a = prevAxes?.[dir];
      const inB = new Set(axisValues(b, b.label));
      const inA = a && mix < 1 ? new Set(axisValues(a, a.label)) : new Set();
      const range = vw[dir];
      const eps = (range.max - range.min) * 1e-6;
      for (const v of new Set([...inA, ...inB])) {
        if (v === 0 || v < range.min - eps || v > range.max + eps) continue;
        const op = inB.has(v) ? (inA.size && !inA.has(v) ? mix : 1) : 1 - mix;
        if (op <= 0.001) continue;
        const key = `${dir}${v}`;
        seenN.add(key);
        let el = numEls.get(key);
        if (!el) {
          el = S('text', { class: `axis-num ${dir}`, 'text-anchor': dir === 'x' ? 'middle' : 'end' }, formatNumber(v));
          numEls.set(key, el);
          numbers.append(el);
        }
        if (dir === 'x') {
          el.setAttribute('x', X(v));
          el.setAttribute('y', four ? ax + fs * 1.25 : bottom + fs * 1.3);
        } else {
          el.setAttribute('x', four ? ay - 12 * u : left - 14 * u);
          el.setAttribute('y', Y(v) + fs * 0.36);
        }
        el.style.opacity = op >= 0.999 ? '' : String(op);
      }
    }
    for (const [key, el] of numEls) {
      if (!seenN.has(key)) {
        el.remove();
        numEls.delete(key);
      }
    }
    zero.setAttribute('x', ay - 12 * u);
    zero.setAttribute('y', ax + fs * 1.25);

    // Story: an axis title in each color
    titleX.textContent = titles?.x ?? '';
    titleY.textContent = titles?.y ?? '';
    titleX.setAttribute('x', left + size / 2);
    titleX.setAttribute('y', bottom + (four ? 46 : 58) * u + 38 * u);
    const ty = left - (four ? 44 : 86) * u - 24 * u;
    titleY.setAttribute('x', ty);
    titleY.setAttribute('y', top + size / 2);
    titleY.setAttribute('transform', `rotate(-90 ${ty} ${top + size / 2})`);
  }

  // ---------- Layers: each mode's points, labels, guides and lines ----------

  const layers = new Map();
  let activeLayer = null;

  function render() {
    if (!view) return;
    drawGrid();
    for (const layer of layers.values()) {
      if (layer === activeLayer || !layer.el.classList.contains('is-off')) layer.draw();
    }
  }

  function createLayer(name) {
    const el = S('g', { class: 'layer is-off', 'data-layer': name });
    const parts = {};
    for (const part of ['places', 'guides', 'lines', 'marks', 'points', 'labels', 'fx']) {
      parts[part] = S('g', { class: part });
      el.append(parts[part]);
    }
    parts.guides.setAttribute('class', 'guides layer-part is-off');
    guidesHost.append(parts.guides);
    parts.lines.setAttribute('clip-path', 'url(#grid-clip)');
    layersEl.append(el);

    const points = [];
    const rings = new Map();
    let guideList = [];
    let lineThrough = null;
    let stepsData = null;
    let places = [];
    const extras = new Set(); // other things drawn from the view (walks, drops)
    let nextId = 1;
    let newest = null;

    // A point: a dot with its glow, and a label beside it
    function add(at, { kind = 'point', label = true, values = null, sub = '', newest: isNew = true, keep = false, fade = true } = {}) {
      const [x, y] = at;
      const g = S('g', { class: 'pt' },
        S('circle', { class: 'pt-glow', r: 30 * u }),
        S('circle', { class: 'pt-dot', r: 11 * u }));
      const pt = { id: nextId++, x, y, kind, g, label: null, values: values ?? [x, y], sub, spot: null, offset: null, tw: null, showLabel: label, keep };
      parts.points.append(g);
      setKind(pt, kind);
      points.push(pt);
      if (label) makeLabel(pt);
      if (isNew) markNewest(pt);
      while (points.filter((p) => !p.keep).length > MAX_POINTS) remove(points.find((p) => !p.keep));
      placePoint(pt);
      if (fade && !reducedMotion()) {
        g.style.opacity = '0';
        requestAnimationFrame(() => { g.style.opacity = ''; });
      }
      layout();
      return pt;
    }

    function setKind(pt, kind) {
      pt.kind = kind;
      pt.g.classList.toggle('is-outline', kind === 'outline');
      pt.g.classList.toggle('is-place', kind === 'place');
      pt.g.classList.toggle('is-wrong', kind === 'wrong');
      pt.label?.g.classList.toggle('is-wrong', kind === 'wrong');
    }

    function markNewest(pt) {
      if (newest && newest !== pt) {
        newest.g.classList.remove('is-new');
        newest.label?.g.classList.remove('is-new', 'is-newest');
      }
      newest = pt;
      if (pt) {
        pt.g.classList.add('is-new');
        pt.label?.g.classList.add('is-new', 'is-newest');
      }
    }

    function makeLabel(pt) {
      const fs = 30 * u;
      const [vx, vy] = pt.values;
      const part = (v, cls) => S('tspan', { class: v == null ? 'tq' : cls }, v == null ? '?' : formatNumber(v));
      const text = S('text', { x: 10 * u, y: fs * 1.02 }, '(', part(vx, 'tx'), ', ', part(vy, 'ty'), ')');
      const g = S('g', { class: 'lbl' });
      const bg = S('rect', { class: 'lbl-bg', rx: 9 * u });
      g.append(bg, text);
      let sub = null;
      if (pt.sub) {
        sub = S('text', { class: 'lbl-sub', x: 10 * u, y: fs * 1.02 + 26 * u }, pt.sub);
        g.append(sub);
      }
      parts.labels.append(g);
      const w = Math.max(text.getComputedTextLength(), sub ? sub.getComputedTextLength() : 0) + 20 * u;
      const h = fs * 1.36 + (sub ? 26 * u : 0);
      bg.setAttribute('width', w);
      bg.setAttribute('height', h);
      pt.label = { g, text, w, h, xIndex: 1, yIndex: 3 + String(pt.values[0] == null ? '?' : formatNumber(pt.values[0])).length };
      g.classList.toggle('is-wrong', pt.kind === 'wrong');
      g.classList.toggle('is-keep', pt.keep);
      if (newest === pt) g.classList.add('is-new', 'is-newest');
      if (!pt.showLabel) g.style.opacity = '0';
    }

    // Where the x and y numbers sit in a label, in stage px (for the walk's
    // numbers to glide into)
    function labelSpots(pt) {
      const L = pt.label;
      if (!L) return null;
      const { x: lx, y: ly } = labelPos(pt);
      const fs = 30 * u;
      const xText = formatNumber(pt.values[0] ?? 0);
      const pre = L.text.getSubStringLength(0, 1);
      const xw = L.text.getSubStringLength(1, xText.length);
      const mid = L.text.getSubStringLength(0, 1 + xText.length + 2);
      const yText = formatNumber(pt.values[1] ?? 0);
      const yw = L.text.getSubStringLength(1 + xText.length + 2, yText.length);
      const base = ly + fs * 1.02;
      return {
        x: { x: lx + 10 * u + pre + xw / 2, y: base - fs * 0.36 },
        y: { x: lx + 10 * u + mid + yw / 2, y: base - fs * 0.36 },
      };
    }

    function setLabelShown(pt, on) {
      pt.showLabel = on;
      if (on && !pt.label) makeLabel(pt);
      if (pt.label) pt.label.g.style.opacity = on ? '' : '0';
      layout();
    }

    function setValues(pt, values) {
      pt.values = values;
      if (pt.label) {
        pt.label.g.remove();
        pt.label = null;
        makeLabel(pt);
        pt.spot = null;
        layout(false);
      }
    }

    function remove(pt, { fade = true } = {}) {
      const i = points.indexOf(pt);
      if (i < 0) return;
      points.splice(i, 1);
      if (newest === pt) newest = null;
      const els = [pt.g, pt.label?.g].filter(Boolean);
      pt.tw?.cancel();
      if (fade && !reducedMotion()) {
        for (const e of els) e.style.opacity = '0';
        setTimeout(() => els.forEach((e) => e.remove()), DURATION.small + 30);
      } else {
        els.forEach((e) => e.remove());
      }
      layout();
    }

    function clear({ fade = true } = {}) {
      for (const pt of [...points]) remove(pt, { fade });
      guideList = [];
      lineThrough = null;
      stepsData = null;
      for (const r of rings.values()) r.set(null);
      drawDecor();
    }

    function placePoint(pt) {
      const px = X(pt.x);
      const py = Y(pt.y);
      pt.g.setAttribute('transform', `translate(${px},${py})`);
      const inside = onGrid([pt.x, pt.y], axes);
      pt.g.classList.toggle('is-gone', !inside);
      pt.g.style.visibility = inside || mix < 1 ? '' : 'hidden';
      if (pt.label) {
        const { x, y } = labelPos(pt);
        pt.label.g.setAttribute('transform', `translate(${x},${y})`);
        pt.label.g.style.visibility = inside ? '' : 'hidden';
      }
    }

    function labelPos(pt) {
      const off = pt.offset ?? spotOffset(pt, pt.spot ?? 0);
      return { x: X(pt.x) + off.dx, y: Y(pt.y) + off.dy };
    }

    function spotOffset(pt, spot) {
      const gap = 15 * u;
      const { w, h } = pt.label;
      return [
        { dx: gap, dy: -gap - h },
        { dx: -gap - w, dy: -gap - h },
        { dx: gap, dy: gap },
        { dx: -gap - w, dy: gap },
      ][spot];
    }

    // Labels try up-right, up-left, down-right, then down-left, to stay clear
    // of the axes, the other points and their labels. They glide to a new spot.
    const labelMode = () => document.documentElement.dataset.labels ?? 'all';
    function layout(animate = true) {
      if (!targetView) return;
      const tv = targetView;
      const mode = labelMode();
      const shown = points.filter((p) => p.label && p.showLabel && onGrid([p.x, p.y], axes)
        && (p.keep || mode === 'all' || (mode === 'newest' && p === newest)));
      const r = 15 * u;
      const obstacles = points.filter((p) => onGrid([p.x, p.y], axes)).map((p) => ({ x: X(p.x, tv) - r, y: Y(p.y, tv) - r, w: 2 * r, h: 2 * r }));
      for (const pl of places) obstacles.push({ x: X(pl.at[0], tv) - 20 * u, y: Y(pl.at[1], tv) - 62 * u, w: 40 * u, h: 44 * u });
      // The axis arrows and their letters
      {
        const f = tv.frame;
        const ax0 = axisXAt(tv);
        const ay0 = axisYAt(tv);
        obstacles.push({ x: ay0 - 22 * u, y: f.top - 80 * u, w: 44 * u, h: 80 * u });
        obstacles.push({ x: f.left + f.size, y: ax0 - 24 * u, w: 70 * u, h: 48 * u });
      }
      // Steps between points (all of them, even before they show): the over
      // and up lines and their numbers
      if (stepsData) {
        stepsData.pairs.slice(1).forEach(([x1, y1], i) => {
          const [x0, y0] = stepsData.pairs[i];
          const a = X(x0, tv); const b = X(x1, tv); const c = Y(y0, tv); const d = Y(y1, tv);
          obstacles.push({ x: Math.min(a, b), y: c - 4 * u, w: Math.abs(b - a), h: 40 * u });
          obstacles.push({ x: b - 4 * u, y: Math.min(c, d), w: 40 * u, h: Math.abs(d - c) });
        });
      }
      // The line through the points: a label it crosses scores worse
      const crossLine = (rect) => {
        if (!lineThrough) return 0;
        const [p, q] = [lineThrough[0], lineThrough.at(-1)];
        const x0 = X(p[0], tv); const y0 = Y(p[1], tv);
        const dx = X(q[0], tv) - x0; const dy = Y(q[1], tv) - y0;
        const side = (x, y) => Math.sign(dx * (y - y0) - dy * (x - x0));
        const s = [side(rect.x, rect.y), side(rect.x + rect.w, rect.y), side(rect.x, rect.y + rect.h), side(rect.x + rect.w, rect.y + rect.h)];
        return s.some((v) => v > 0) && s.some((v) => v < 0) ? rect.w * rect.h * 3 : 0;
      };
      const placed = [];
      const ax = axisXAt(tv);
      const ay = axisYAt(tv);
      const { left, top, size } = tv.frame;
      const four = isFour(axes);
      const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      // Oldest first, so labels already on screen keep their spots
      for (const pt of shown) {
        const px = X(pt.x, tv);
        const py = Y(pt.y, tv);
        let best = 0;
        let bestScore = Infinity;
        for (let s = 0; s < 4; s++) {
          const off = spotOffset(pt, s);
          const rect = { x: px + off.dx, y: py + off.dy, w: pt.label.w, h: pt.label.h };
          let score = s * 40 + (pt.spot != null && pt.spot !== s ? 150 : 0);
          for (const p of placed) score += overlap(rect, p) * 12;
          for (const o of obstacles) score += overlap(rect, o) * 8;
          score += crossLine(rect);
          // Keep inside the stage (with room for the newest label's ring),
          // clear of the Pause button
          const room = { x: 6 * u, y: 6 * u, w: W - 12 * u, h: H - PAUSE_ROOM * u - 6 * u };
          score += (rect.w * rect.h - overlap(rect, room)) * 30;
          if (!four) {
            // Outside the grid is where the axis numbers are (left and
            // below); above and to the right is free
            const grid = { x: left - 2 * u, y: top - 64 * u, w: size + 70 * u, h: size + 66 * u };
            score += (rect.w * rect.h - overlap(rect, grid)) * 10;
          } else {
            if (rect.x < ay && rect.x + rect.w > ay) score += 900;
            if (rect.y < ax && rect.y + rect.h > ax) score += 900;
          }
          if (score < bestScore) {
            bestScore = score;
            best = s;
          }
        }
        const off = spotOffset(pt, best);
        placed.push({ x: px + off.dx, y: py + off.dy, w: pt.label.w, h: pt.label.h });
        moveLabel(pt, best, animate);
      }
      for (const pt of points) placePoint(pt);
    }

    function moveLabel(pt, spot, animate) {
      const target = spotOffset(pt, spot);
      pt.spot = spot;
      pt.tw?.cancel();
      const from = pt.offset;
      if (!animate || !from || (from.dx === target.dx && from.dy === target.dy)) {
        pt.offset = target;
        placePoint(pt);
        return;
      }
      pt.tw = tween(DURATION.small, (t) => {
        pt.offset = { dx: lerp(from.dx, target.dx, t), dy: lerp(from.dy, target.dy, t) };
        placePoint(pt);
      });
    }

    function pulse(pts) {
      for (const pt of [pts].flat()) {
        pt.g.classList.remove('is-pulse');
        void pt.g.getBoundingClientRect();
        pt.g.classList.add('is-pulse');
        setTimeout(() => pt.g.classList.remove('is-pulse'), 950);
      }
    }

    // ---------- Rings, guides, the line, steps, places ----------

    // A hollow ring at a point: where the point would go, a guess, or a wrong one
    function ring(key) {
      if (rings.has(key)) return rings.get(key);
      const c = S('circle', { class: 'ring is-off', r: 17 * u });
      parts.marks.append(c);
      let at = null;
      const api = {
        set(p, cls = '') {
          at = p;
          c.setAttribute('class', `ring ${cls}${p ? '' : ' is-off'}`);
          api.draw();
        },
        get at() { return at; },
        draw() {
          if (!at || !view) return;
          c.setAttribute('r', 17 * u);
          c.setAttribute('cx', X(at[0]));
          c.setAttribute('cy', Y(at[1]));
          c.style.visibility = onGrid(at, axes) ? '' : 'hidden';
        },
      };
      rings.set(key, api);
      return api;
    }

    // Guides: thin dashed lines from the axes to a point. Each item:
    // { at: [x, y], axis: 'x' (up from the x-axis) or 'y' (across from the
    // y-axis), cls, draw: 0..1 }
    function setGuides(list) {
      guideList = list.map((g) => ({ draw: 1, ...g }));
      parts.guides.replaceChildren(...guideList.map((g) => {
        g.el = S('line', { class: `guide ${g.axis} ${g.cls ?? ''}` });
        return g.el;
      }));
      drawDecor();
    }
    function guideDraw(i, draw, opacity = 1) {
      const g = guideList[i];
      if (!g) return;
      g.draw = draw;
      g.el.style.opacity = String(opacity);
      drawDecor();
    }

    function setLine(pts) {
      const had = lineThrough;
      lineThrough = pts && pts.length >= 2 ? pts : null;
      if (!lineThrough) {
        if (had) layout();
        const old = parts.lines.querySelector('.fit-line');
        if (old) {
          old.style.opacity = '0';
          setTimeout(() => old.remove(), DURATION.move);
          old.classList.remove('fit-line');
          old.classList.add('fit-line-gone');
        }
        return;
      }
      layout();
      let el = parts.lines.querySelector('.fit-line');
      if (!el) {
        el = S('line', { class: 'fit-line' });
        el.style.opacity = '0';
        el.style.transition = `opacity ${DURATION.move}ms`;
        parts.lines.prepend(el);
        requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = ''; }));
      }
      drawDecor();
    }

    // Steps between neighboring points: over (x color), then up (y color),
    // each with its number. shown: how many are drawn so far.
    function setSteps(pairs, shown = pairs?.length ?? 0) {
      const had = stepsData;
      stepsData = pairs ? { pairs, shown } : null;
      parts.lines.querySelectorAll('.step').forEach((e) => e.remove());
      if (had || stepsData) layout();
      if (!stepsData) return;
      stepsData.els = pairs.slice(1).map((p, i) => {
        const [ox, oy] = pairs[i];
        const g = S('g', { class: 'step' },
          S('path', { class: 'step-path x' }),
          S('path', { class: 'step-path y' }),
          S('text', { class: 'step-num x halo', 'text-anchor': 'middle' }, formatNumber(p[0] - ox)),
          S('text', { class: 'step-num y halo', 'text-anchor': 'start' }, formatNumber(p[1] - oy)));
        g.style.transition = `opacity ${DURATION.small}ms`;
        parts.lines.append(g);
        return g;
      });
      drawDecor();
    }
    function showSteps(n) {
      if (stepsData) {
        stepsData.shown = n;
        drawDecor();
      }
    }

    function setPlaces(list, { on = null } = {}) {
      places = list ?? [];
      parts.places.replaceChildren(...places.map((pl) => {
        const g = S('g', { class: `place${on && on(pl) ? ' is-on' : ''}` },
          S('g', { class: 'place-icon', html: PLACE_ICONS[pl.icon] ?? '' }),
          S('circle', { class: 'pt-dot place-dot', r: 5 * u }));
        g.place = pl;
        return g;
      }));
      drawDecor();
      layout();
    }
    function lightPlace(test) {
      for (const g of parts.places.children) g.classList.toggle('is-on', Boolean(test?.(g.place)));
    }

    function drawDecor() {
      if (!view) return;
      for (const r of rings.values()) r.draw();
      const ax = axisXAt();
      const ay = axisYAt();
      for (const g of guideList) {
        const [gx, gy] = g.at;
        const px = X(gx);
        const py = Y(gy);
        if (g.axis === 'x') {
          g.el.setAttribute('x1', px); g.el.setAttribute('x2', px);
          g.el.setAttribute('y1', ax); g.el.setAttribute('y2', lerp(ax, py, g.draw));
        } else {
          g.el.setAttribute('y1', py); g.el.setAttribute('y2', py);
          g.el.setAttribute('x1', ay); g.el.setAttribute('x2', lerp(ay, px, g.draw));
        }
        g.el.style.visibility = onGrid(g.at, axes) ? '' : 'hidden';
      }
      const line = parts.lines.querySelector('.fit-line');
      if (line && lineThrough) {
        const [a, b] = [lineThrough[0], lineThrough.at(-1)];
        const ax0 = X(a[0]); const ay0 = Y(a[1]);
        const bx0 = X(b[0]); const by0 = Y(b[1]);
        const dx = bx0 - ax0; const dy = by0 - ay0;
        const len = Math.hypot(dx, dy) || 1;
        const far = 4 * (W + H);
        line.setAttribute('x1', ax0 - (dx / len) * far);
        line.setAttribute('y1', ay0 - (dy / len) * far);
        line.setAttribute('x2', bx0 + (dx / len) * far);
        line.setAttribute('y2', by0 + (dy / len) * far);
      }
      if (stepsData) {
        const { pairs, els, shown } = stepsData;
        els.forEach((g, i) => {
          const [x0, y0] = pairs[i];
          const [x1, y1] = pairs[i + 1];
          const [pathX, pathY, numX, numY] = g.children;
          const p0 = [X(x0), Y(y0)];
          const corner = [X(x1), Y(y0)];
          const p1 = [X(x1), Y(y1)];
          const inset = 13 * u;
          pathX.setAttribute('d', `M${p0[0] + inset},${p0[1]}H${corner[0]}`);
          pathY.setAttribute('d', `M${corner[0]},${corner[1]}V${p1[1] + (y1 > y0 ? inset : -inset)}`);
          numX.setAttribute('x', (p0[0] + corner[0]) / 2);
          numX.setAttribute('y', p0[1] + 26 * u);
          numY.setAttribute('x', corner[0] + 9 * u);
          numY.setAttribute('y', (corner[1] + p1[1]) / 2 + 8 * u);
          g.style.opacity = i < shown ? '1' : '0';
        });
      }
      for (const g of parts.places.children) {
        const [x, y] = g.place.at;
        const px = X(x);
        const py = Y(y);
        const icon = g.children[0];
        const s = 34 * u / 24;
        icon.setAttribute('transform', `translate(${px - 17 * u},${py - 60 * u}) scale(${s})`);
        icon.style.strokeWidth = String(2.2);
        g.children[1].setAttribute('cx', px);
        g.children[1].setAttribute('cy', py);
        g.children[1].setAttribute('r', 5 * u);
      }
      for (const fn of extras) fn();
    }

    function draw() {
      for (const pt of points) {
        pt.g.children[0].setAttribute('r', 30 * u);
        pt.g.children[1].setAttribute('r', 11 * u);
        placePoint(pt);
      }
      drawDecor();
    }

    const layer = {
      guidesEl: parts.guides,
      name,
      el,
      parts,
      fx: parts.fx,
      get points() { return points; },
      get newest() { return newest; },
      add,
      remove,
      clear,
      setKind,
      markNewest,
      setLabelShown,
      setValues,
      labelSpots,
      labelPos,
      layout,
      pulse,
      ring,
      setGuides,
      guideDraw,
      setLine,
      setSteps,
      showSteps,
      setPlaces,
      lightPlace,
      draw,
      drawDecor,
      // fn() runs whenever the view changes (a walk's trails, say). Returns remove().
      onView(fn) {
        extras.add(fn);
        return () => extras.delete(fn);
      },
      find: (at) => points.find((p) => p.x === at[0] && p.y === at[1]),
    };
    layers.set(name, layer);
    return layer;
  }

  // ---------- Changing the grid ----------

  // The grid eases to new axes (and axis titles). Points glide to their new
  // places, and points that no longer fit fade out.
  let settled = false; // the first grid a mode asks for shows at once
  function setAxes(next, { titles: nextTitles = titles, animate = true } = {}) {
    const same = JSON.stringify(next) === JSON.stringify(axes) && JSON.stringify(nextTitles) === JSON.stringify(titles);
    if (same && settled) return;
    if (!settled) animate = false;
    settled = true;
    rescale?.cancel();
    fromView = view ?? viewFor(next, nextTitles);
    prevAxes = view ? axes : null;
    axes = { x: { ...next.x }, y: { ...next.y } };
    titles = nextTitles;
    targetView = viewFor(axes, titles);
    for (const layer of layers.values()) layer.layout();
    if (!animate || !view || reducedMotion()) {
      mix = 1;
      view = targetView;
      prevAxes = null;
      render();
      return;
    }
    mix = 0;
    rescale = tween(DURATION.move, (t) => {
      mix = t;
      view = mixView(fromView, targetView, t);
      if (t >= 1) {
        prevAxes = null;
        view = targetView;
      }
      render();
    });
  }

  function showLayer(name) {
    const next = layers.get(name) ?? null;
    activeLayer = next;
    for (const layer of layers.values()) {
      layer.el.classList.toggle('is-off', layer !== next);
      layer.guidesEl.classList.toggle('is-off', layer !== next);
    }
    next?.draw();
  }

  // ---------- Picking a crossing with the mouse ----------

  let picker = null;
  function pickAt(event) {
    if (!view) return null;
    const r = root.getBoundingClientRect();
    const px = event.clientX - r.left;
    const py = event.clientY - r.top;
    const { left, top, size } = targetView.frame;
    const sx = size / (axes.x.max - axes.x.min);
    const sy = size / (axes.y.max - axes.y.min);
    const x = Math.round((axes.x.min + (px - left) / sx) / axes.x.line) * axes.x.line;
    const y = Math.round((axes.y.min + (top + size - py) / sy) / axes.y.line) * axes.y.line;
    const half = Math.max(sx * axes.x.line, 24 * u) / 2;
    if (Math.abs(X(x, targetView) - px) > half || Math.abs(Y(y, targetView) - py) > Math.max(sy * axes.y.line, 24 * u) / 2) return null;
    const at = [Math.round(x * 1e6) / 1e6 + 0, Math.round(y * 1e6) / 1e6 + 0];
    return onGrid(at, axes) ? at : null;
  }
  root.addEventListener('pointermove', (event) => {
    if (!picker) return;
    const at = pickAt(event);
    root.classList.toggle('is-picking', Boolean(at));
    picker.hover?.(at);
  });
  root.addEventListener('pointerleave', () => {
    root.classList.remove('is-picking');
    picker?.hover?.(null);
  });
  root.addEventListener('click', (event) => {
    if (!picker) return;
    const at = pickAt(event);
    if (at) picker.pick?.(at);
  });

  // ---------- Size ----------

  // A view from the start, so modes can add points before the first setAxes
  measure();
  view = targetView = fromView = viewFor(axes, titles);
  function remeasure() {
    measure();
    rescale?.finish();
    targetView = viewFor(axes, titles);
    view = targetView;
    fromView = view;
    for (const layer of layers.values()) {
      for (const pt of layer.points) {
        if (pt.label) {
          pt.offset = null;
          makeLabelAgain(layer, pt);
        }
      }
      layer.layout(false);
    }
    render();
    for (const fn of resizeListeners) fn();
  }
  new ResizeObserver(remeasure).observe(root);
  const resizeListeners = new Set();
  // Labels are measured in pixels, so a new window size measures them again
  function makeLabelAgain(layer, pt) {
    layer.setValues(pt, pt.values);
    if (!pt.showLabel && pt.label) pt.label.g.style.opacity = '0';
  }

  return {
    el: root,
    get u() { return u; },
    get W() { return W; },
    get H() { return H; },
    get axes() { return axes; },
    get frame() { return (targetView ?? viewFor(axes, titles)).frame; },
    get pauseRoom() { return PAUSE_ROOM * u; },
    X: (v) => X(v),
    Y: (v) => Y(v),
    axisXAt: () => axisXAt(),
    axisYAt: () => axisYAt(),
    // A grid point in client (page) coordinates, for things that glide across the page
    toClient([x, y], { final = false } = {}) {
      const r = root.getBoundingClientRect();
      const vw = final ? targetView : view;
      return { x: r.left + X(x, vw), y: r.top + Y(y, vw) };
    },
    stageToClient(px, py) {
      const r = root.getBoundingClientRect();
      return { x: r.left + px, y: r.top + py };
    },
    layer: (name) => layers.get(name) ?? createLayer(name),
    showLayer,
    setAxes,
    setGridShown(on) { gridwrap.classList.toggle('is-off', !on); },
    setNumbersHidden(on) { gridwrap.classList.toggle('numbers-hidden', on); },
    setPicker(p) {
      picker = p;
      if (!p) root.classList.remove('is-picking');
    },
    onResize(fn) { resizeListeners.add(fn); },
    relayout() {
      for (const layer of layers.values()) layer.layout();
    },
    render,
    remeasure,
  };
}
