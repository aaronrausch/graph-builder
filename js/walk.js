// The app's two signature animations, both on the playback clock (Pause
// stops them mid-step):
//
// The walk: a dot appears at the origin, walks over x one grid line at a time
// with an orange trail and a counting chip, turns, walks up y with a blue
// trail and chip, and lands. The two counts glide into the label "(3, 5)",
// and the trails thin into dashed guides.
//
// The drop: the x number flies from its place (a table cell, say) to its spot
// on the x-axis and the y number to the y-axis, guides shoot up and across,
// and the dot lands where they cross.

import { svg as S, h, center } from './ui.js';
import { play, span, settle, lerp, passed } from './anim.js';
import { walkTimeline, formatNumber } from './math.js';
import { DROP } from './config.js';
import * as sound from './sound.js';

const smooth = (p) => p * p * (3 - 2 * p);

// Fades the guides out a little after they're drawn (Settings: Fade)
function fadeLater(layer, fade) {
  layer.parts.guides.classList.remove('is-faded');
  if (!fade) return;
  clearTimeout(layer.fadeTimer);
  layer.fadeTimer = setTimeout(() => layer.parts.guides.classList.add('is-faded'), 1400);
}

// Walks to (x, y) and adds the point to the layer. Returns the play handle
// (cancel, finish, done) with .point once it has landed.
//   onProgress({ x, y }): the counts so far, whenever one changes
//   onLand(point): as the dot lands
//   quick: 'x' or 'y' walks that way fast (Missing's reveal)
//   values: what the label shows ([3, null] reads "(3, ?)")
export function walk(stage, layer, [x, y], {
  speed = 1, quick = null, onProgress, onLand, label = true, values = null, sub = '', guides = true, fadeGuides = false, kind = 'point',
} = {}) {
  const u = stage.u;
  const tl = walkTimeline(x, y, stage.axes, speed, { quick });
  const xSteps = tl.steps.filter((s) => s.axis === 'x');
  const ySteps = tl.steps.filter((s) => s.axis === 'y');
  const xEnd = xSteps.at(-1)?.t1 ?? tl.start.t1;
  const dirX = Math.sign(x) || 1;
  const dirY = Math.sign(y) || 1;

  const chip = (axis) => {
    const rect = S('rect');
    const text = S('text', { 'text-anchor': 'middle' });
    const g = S('g', { class: `wchip ${axis}` }, rect, text);
    g.style.opacity = '0';
    return { g, rect, text, value: null, w: 0 };
  };
  const trailX = S('line', { class: 'trail x' });
  const trailY = S('line', { class: 'trail y' });
  const headX = S('path', { class: 'trail-head x' });
  const headY = S('path', { class: 'trail-head y' });
  const glow = S('circle', { class: 'walker-glow' });
  const dot = S('circle', { class: 'walker' });
  const ring = S('circle', { class: 'land-ring' });
  const cx = chip('x');
  const cy = chip('y');
  const flyX = S('text', { class: 'fly-num x', 'text-anchor': 'middle' });
  const flyY = S('text', { class: 'fly-num y', 'text-anchor': 'middle' });
  const g = S('g', { class: 'walk' }, trailX, trailY, headX, headY, ring, glow, dot, cx.g, cy.g, flyX, flyY);
  layer.fx.append(g);

  let lastT = -1;
  let shownX = null;
  let shownY = null;
  let point = null;
  let spots = null;
  let flyFrom = null;
  let cleaned = false;

  const setChip = (c, value, px, py) => {
    if (c.value !== value) {
      c.value = value;
      c.text.textContent = formatNumber(value);
      c.w = c.text.getComputedTextLength() + 26 * u;
      c.rect.setAttribute('width', c.w);
      c.rect.setAttribute('height', 46 * u);
      c.rect.setAttribute('x', -c.w / 2);
      c.rect.setAttribute('y', -23 * u);
      c.rect.setAttribute('rx', 10 * u);
      c.text.setAttribute('y', 11 * u);
    }
    c.g.setAttribute('transform', `translate(${px},${py})`);
  };

  // Where along an axis the dot is at time t, and the last grid line it reached
  const along = (steps, t) => {
    let pos = 0;
    let reached = 0;
    for (const s of steps) {
      if (t >= s.t1) {
        pos = s.to;
        reached = s.to;
      } else {
        if (t > s.t0) pos = lerp(s.from, s.to, smooth((t - s.t0) / (s.t1 - s.t0)));
        break;
      }
    }
    return { pos, reached };
  };

  const head = (el, px, py, dx, dy, on) => {
    if (!on) {
      el.setAttribute('d', '');
      return;
    }
    const L = 12 * u;
    const w = 7 * u;
    const tx = px + dx * (11 * u + 14 * u);
    const ty = py + dy * (11 * u + 14 * u);
    const bx = tx - dx * L;
    const by = ty - dy * L;
    el.setAttribute('d', `M${tx},${ty}L${bx - dy * w},${by + dx * w}L${bx + dy * w},${by - dx * w}Z`);
  };

  function land() {
    point = layer.add([x, y], { label, values, sub, newest: true, fade: false, kind });
    if (point.label) point.label.g.style.opacity = '0';
    spots = point.label ? layer.labelSpots(point) : null;
    if (guides) layer.setGuides([{ at: [x, y], axis: 'x', draw: 0 }, { at: [x, y], axis: 'y', draw: 0 }]);
    layer.parts.guides.classList.remove('is-faded');
    sound.pop();
    onLand?.(point);
  }

  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    g.remove();
    stopView();
    if (point) {
      if (point.label) point.label.g.style.opacity = point.showLabel ? '' : '0';
      point.g.children[1].setAttribute('r', 11 * u);
      if (guides) {
        layer.guideDraw(0, 1);
        layer.guideDraw(1, 1);
        fadeLater(layer, fadeGuides);
      }
    }
  }

  function render(t, done) {
    const X = stage.X;
    const Y = stage.Y;
    const ox = X(0);
    const oy = Y(0);
    const vx = along(xSteps, t);
    const vy = along(ySteps, t);
    if (!done) {
      for (const s of tl.steps) if (passed(lastT, t, s.t1)) sound.click(s.axis === 'y');
    }
    lastT = t;
    if (vx.reached !== shownX || vy.reached !== shownY) {
      shownX = vx.reached;
      shownY = vy.reached;
      onProgress?.({ x: shownX, y: shownY });
    }

    const px = X(vx.pos);
    const py = Y(vy.pos);
    // The dot: appears with a soft pulse, then walks
    const p0 = span(t, 0, tl.start.t1, settle);
    const pulse = Math.sin(Math.PI * Math.min(1, t / Math.max(1e-6, tl.start.t1)));
    const landing = t >= tl.land.t0;
    dot.setAttribute('cx', px); dot.setAttribute('cy', py);
    dot.setAttribute('r', 11 * u * p0);
    glow.setAttribute('cx', px); glow.setAttribute('cy', py);
    glow.setAttribute('r', 34 * u * (1 + 0.45 * pulse));
    dot.style.opacity = landing ? '0' : '1';
    glow.style.opacity = landing ? '0' : String(p0);

    // Trails
    const fade = landing ? 1 - span(t, tl.land.t0, tl.land.t1) : 1;
    trailX.setAttribute('x1', ox); trailX.setAttribute('y1', oy);
    trailX.setAttribute('x2', px); trailX.setAttribute('y2', oy);
    trailX.style.opacity = vx.pos === 0 ? '0' : String(fade);
    const upStarted = ySteps.length && t > ySteps[0].t0;
    trailY.setAttribute('x1', X(x)); trailY.setAttribute('y1', oy);
    trailY.setAttribute('x2', X(x)); trailY.setAttribute('y2', py);
    trailY.style.opacity = upStarted ? String(fade) : '0';
    const overNow = xSteps.length && t > xSteps[0].t0 && t < xEnd;
    const upNow = ySteps.length && t > ySteps[0].t0 && !landing;
    head(headX, px, oy, dirX, 0, overNow);
    head(headY, X(x), py, 0, -dirY, upNow);

    // Counting chips: orange above the dot while it walks over, then aside
    // as it turns; blue beside the dot while it walks up
    if (vx.reached !== 0 && !landing) {
      const parkP = span(t, xEnd, xEnd + 0.25);
      const parkX = X(x) - dirX * ((cx.w || 40 * u) / 2 + 18 * u);
      const chipX = ySteps.length ? lerp(px, parkX, parkP) : px;
      setChip(cx, vx.reached, chipX, oy - 44 * u);
      cx.g.style.opacity = '1';
    } else if (!landing) cx.g.style.opacity = '0';
    if (vy.reached !== 0 && !landing) {
      setChip(cy, vy.reached, X(x) + dirX * ((cy.w || 40 * u) / 2 + 24 * u), py);
      cy.g.style.opacity = '1';
    } else if (!landing) cy.g.style.opacity = '0';

    // Landing: the point settles with a glow ring, and the two counts glide
    // into its label
    if (landing) {
      if (!point) {
        flyFrom = {
          x: cx.value ? chipCenter(cx) : { x: ox, y: oy - 44 * u },
          y: cy.value ? chipCenter(cy) : { x: X(x) + dirX * 40 * u, y: Y(y) },
        };
        land();
      }
      const p = span(t, tl.land.t0, tl.land.t1);
      const ps = span(t, tl.land.t0, tl.land.t1, settle);
      point.g.children[1].setAttribute('r', 11 * u * (1 + 0.35 * (1 - ps)));
      ring.setAttribute('cx', X(x)); ring.setAttribute('cy', Y(y));
      ring.setAttribute('r', 11 * u + 34 * u * p);
      ring.style.opacity = String(0.9 * (1 - p));
      cx.g.style.opacity = String(Math.max(0, 1 - p * 4));
      cy.g.style.opacity = String(Math.max(0, 1 - p * 4));
      if (spots) {
        const pf = span(t, tl.land.t0, tl.land.t0 + (tl.land.t1 - tl.land.t0) * 0.75);
        const fly = (el, from, to, value) => {
          el.textContent = formatNumber(value);
          el.setAttribute('x', lerp(from.x, to.x, pf));
          el.setAttribute('y', lerp(from.y, to.y, pf) + 10 * u);
          el.style.opacity = String(1 - span(t, tl.land.t0 + (tl.land.t1 - tl.land.t0) * 0.8, tl.land.t1));
        };
        if (values?.[0] !== null) fly(flyX, flyFrom.x, spots.x, x);
        if (values?.[1] !== null) fly(flyY, flyFrom.y, spots.y, y);
        if (point.label && point.showLabel) point.label.g.style.opacity = String(span(t, tl.land.t0 + (tl.land.t1 - tl.land.t0) * 0.55, tl.land.t1));
      }
      if (guides) {
        layer.guideDraw(0, p);
        layer.guideDraw(1, p);
      }
    }
    if (done) cleanup();
  }

  const chipCenter = (c) => {
    const m = /translate\(([-\d.e]+),([-\d.e]+)\)/.exec(c.g.getAttribute('transform') ?? '');
    return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 0, y: 0 };
  };

  const stopView = layer.onView(() => {});
  const handle = play(tl.total, render);
  const cancel = handle.cancel;
  handle.cancel = () => {
    cancel();
    cleanup();
  };
  Object.defineProperty(handle, 'point', { get: () => point });
  return handle;
}

// Drops the point (x, y) onto the grid from the x and y numbers' places on
// the page. from: { x: element, y: element } (either can be left out).
// scale shortens it (a fill of many drops).
export function drop(stage, layer, [x, y], {
  from = {}, speed = 1, scale = 1, onLand, label = true, values = null, sub = '', guides = true, fadeGuides = false, kind = 'point',
} = {}) {
  const u = stage.u;
  const k = speed * scale;
  const tFly = from.x || from.y ? DROP.fly * k : 0;
  const tGuide = tFly + DROP.guide * k;
  const total = tGuide + DROP.land * k;
  const fs = 30 * u;

  // The numbers' flights: from the page to their spots beside the axes
  const flyer = (value, axis) => {
    const el = h('div', { class: `glide ${axis}` }, formatNumber(value));
    el.style.fontSize = `${fs}px`;
    el.style.opacity = '0';
    document.body.append(el);
    return el;
  };
  const fx = from.x ? flyer(x, 'x') : null;
  const fy = from.y ? flyer(y, 'y') : null;
  const startX = from.x ? (from.x.getBoundingClientRect ? center(from.x) : from.x) : null;
  const startY = from.y ? (from.y.getBoundingClientRect ? center(from.y) : from.y) : null;
  const four = stage.axes.x.min < 0 || stage.axes.y.min < 0;
  const endX = () => stage.stageToClient(stage.X(x), (four ? stage.axisXAt() : stage.frame.top + stage.frame.size) + 26 * u);
  const endY = (w) => stage.stageToClient((four ? stage.axisYAt() : stage.frame.left) - 14 * u - w / 2, stage.Y(y));

  let point = null;
  let cleaned = false;
  const place = (el, p) => {
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${p.x - r.width / 2}px, ${p.y - r.height / 2}px)`;
  };

  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    fx?.remove();
    fy?.remove();
    if (point) {
      if (point.label) point.label.g.style.opacity = point.showLabel ? '' : '0';
      point.g.children[1].setAttribute('r', 11 * u);
      if (guides) {
        layer.guideDraw(0, 1);
        layer.guideDraw(1, 1);
        fadeLater(layer, fadeGuides);
      }
    }
  }

  function render(t, done) {
    const pf = span(t, 0, tFly);
    if (fx) {
      const a = startX;
      const b = endX();
      place(fx, { x: lerp(a.x, b.x, pf), y: lerp(a.y, b.y, pf) });
      fx.style.opacity = String(1 - span(t, tGuide + DROP.land * k * 0.4, total));
    }
    if (fy) {
      const a = startY;
      const b = endY(fy.getBoundingClientRect().width);
      place(fy, { x: lerp(a.x, b.x, pf), y: lerp(a.y, b.y, pf) });
      fy.style.opacity = String(1 - span(t, tGuide + DROP.land * k * 0.4, total));
    }
    if (t >= tFly && guides && !point && !layer.dropGuides) {
      layer.setGuides([{ at: [x, y], axis: 'x', draw: 0 }, { at: [x, y], axis: 'y', draw: 0 }]);
      layer.parts.guides.classList.remove('is-faded');
      layer.dropGuides = true;
    }
    if (guides && t >= tFly) {
      const pg = span(t, tFly, tGuide);
      layer.guideDraw(0, pg);
      layer.guideDraw(1, pg);
    }
    if (t >= tGuide) {
      if (!point) {
        layer.dropGuides = false;
        point = layer.add([x, y], { label, values, sub, newest: true, fade: false, kind });
        if (point.label) point.label.g.style.opacity = '0';
        sound.pop();
        onLand?.(point);
      }
      const ps = span(t, tGuide, total, settle);
      point.g.children[1].setAttribute('r', 11 * u * Math.max(0.01, ps));
      if (point.label && point.showLabel) point.label.g.style.opacity = String(span(t, tGuide + (total - tGuide) * 0.3, total));
    }
    if (done) cleanup();
  }

  const handle = play(total, render);
  const cancel = handle.cancel;
  handle.cancel = () => {
    cancel();
    layer.dropGuides = false;
    cleanup();
  };
  Object.defineProperty(handle, 'point', { get: () => point });
  return handle;
}
