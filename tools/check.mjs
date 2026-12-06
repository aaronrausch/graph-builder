// The one check to run before every push:  node tools/check.mjs
//
// Needs Node 22 or later and Google Chrome. No npm. In about a minute it:
//   1. runs the tests (node --test tests/)
//   2. stamps the file versions and checks every address carries the same one
//   3. starts its own small server and its own headless Chrome (a fresh
//      profile on a free port, always closed at the end), opens every mode
//      with the largest numbers at 1920 × 1080, 1280 × 720 and 1024 × 768,
//      with a story, and in light, and checks for errors, requests to other
//      sites, things outside the window or their column, things overlapping,
//      and text under 14 px (at 1920 × 1080)
//   4. runs each mode's main action and checks the answer in the card
//   5. times the longest walk, fill, reveal and share-out at Normal speed
// Screenshots go to checks/ (not committed). It ends with "Ready to push",
// or a list of what failed.

import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { stamp, modules } from './stamp.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const started = Date.now();
const failures = [];
const line = (ok, text) => {
  console.log(`${ok ? '  ok  ' : '  FAIL'}  ${text}`);
  if (!ok) failures.push(text);
};

const CHROME = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));

// ---------- 1. Tests ----------

{
  const run = spawnSync(process.execPath, ['--test', 'tests/'], { cwd: root, encoding: 'utf8' });
  const pass = /# pass (\d+)/.exec(run.stdout)?.[1] ?? '0';
  const fail = /# fail (\d+)/.exec(run.stdout)?.[1] ?? '?';
  line(run.status === 0, `tests: ${pass} passed, ${fail} failed`);
  if (run.status !== 0) console.log(run.stdout.split('\n').filter((l) => /not ok|Error|expected|actual/.test(l)).slice(0, 20).join('\n'));
}

// ---------- 2. Stamp ----------

{
  const { version } = stamp();
  const files = ['index.html', 'help.html'].map((f) => readFileSync(join(root, f), 'utf8'));
  const versions = new Set(files.flatMap((text) => [...text.matchAll(/\?v=([\w-]+)/g)].map((m) => m[1])));
  line(versions.size === 1 && versions.has(version), `stamp: every address carries ?v=${version}`);
  const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(files[0])[1]).imports;
  const missing = modules().filter((m) => !map[`./${m}`]);
  line(missing.length === 0, `stamp: all ${modules().length} modules are in the import map${missing.length ? ` (missing ${missing.join(', ')})` : ''}`);
}

if (!CHROME) {
  line(false, 'Chrome not found (set CHROME to its path)');
  console.log(`\nNot ready: ${failures.length} checks failed`);
  process.exit(1);
}

// ---------- 3. A server and a Chrome of our own ----------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.md': 'text/plain', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(root, path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(root) || !existsSync(file)) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const profile = mkdtempSync(join(tmpdir(), 'graph-builder-check-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--disable-extensions', '--force-color-profile=srgb', 'about:blank',
], { stdio: 'ignore' });
let closed = false;
const chromeExited = new Promise((r) => chrome.once('exit', r));
function closeAll() {
  if (closed) return;
  closed = true;
  try { chrome.kill('SIGKILL'); } catch {}
  server.close();
}
// Chrome may still be writing its profile as it closes, so wait for it first
async function removeProfile() {
  closeAll();
  await Promise.race([chromeExited, sleep(3000)]);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch {}
}
process.on('exit', () => {
  closeAll();
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
});
process.on('SIGINT', () => { closeAll(); process.exit(1); });

async function devtoolsPort() {
  const file = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200; i++) {
    if (existsSync(file)) {
      const [port] = readFileSync(file, 'utf8').split('\n');
      if (port) return Number(port);
    }
    await sleep(50);
  }
  throw new Error('Chrome did not start');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A small DevTools client for one page, in a window and a browser context
// of its own: two pages can run side by side, each drawing as if it were in
// front, and neither sees the other's saved settings
async function openPage(port) {
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const browser = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r, j) => { browser.onopen = r; browser.onerror = j; });
  let n = 0;
  const pending = new Map();
  browser.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  };
  const call = (method, params) => new Promise((resolve, reject) => {
    pending.set(++n, { resolve, reject });
    browser.send(JSON.stringify({ id: n, method, params }));
  });
  const { browserContextId } = await call('Target.createBrowserContext', {});
  const { targetId } = await call('Target.createTarget', { url: 'about:blank', newWindow: true, browserContextId });
  browser.close();
  const ws = new WebSocket(`ws://127.0.0.1:${port}/devtools/page/${targetId}`);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const waiting = new Map();
  const listeners = new Set();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && waiting.has(msg.id)) {
      const { resolve, reject } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners) fn(msg);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    waiting.set(n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const page = {
    send,
    on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    // Every step has a time limit, so a stuck page fails the check instead of hanging it
    async eval(expression, limit = 30000) {
      let timer;
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${limit / 1000} s: ${expression.slice(0, 80)}`)), limit); });
      const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }), late]).finally(() => clearTimeout(timer));
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    close: () => ws.close(),
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Log.enable');
  // Every load starts from no saved settings
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'try { localStorage.clear(); } catch {}' });
  return page;
}

// ---------- In the page ----------

// Runs in the page: what's wrong with the layout, as a list of lines
const LAYOUT = String.raw`(() => {
  const out = [];
  const W = innerWidth, H = innerHeight;
  const minText = __MIN_TEXT__;
  const shown = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
      if (e.hidden) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const name = (el) => {
    const cls = typeof el.className === 'string' ? el.className : el.className?.baseVal ?? '';
    const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls.trim().split(/\s+/).join('.') : '') + (text ? ' "' + text + '"' : '');
  };
  const inside = (r, b, slack = 1.5) => r.left >= b.left - slack && r.top >= b.top - slack && r.right <= b.right + slack && r.bottom <= b.bottom + slack;
  const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const win = { left: 0, top: 0, right: W, bottom: H };
  const html = [...document.querySelectorAll('.app *, .timer')].filter((el) => !el.closest('svg') && shown(el));
  for (const el of html) {
    const r = el.getBoundingClientRect();
    if (!inside(r, win)) out.push('outside the window: ' + name(el));
  }
  // Each column keeps what's in it
  for (const rail of document.querySelectorAll('.rail')) {
    const b = rail.getBoundingClientRect();
    for (const el of rail.querySelectorAll('*')) {
      if (el.closest('svg') || el.closest('.field-error') || !shown(el)) continue;
      if (!inside(el.getBoundingClientRect(), b)) out.push('outside its column: ' + name(el));
    }
  }
  // Nothing overlaps its neighbors in the columns and the top bar
  const blocks = [...document.querySelectorAll('.rail *, .topbar *')].filter((el) => !el.closest('svg') && shown(el) && el.children.length);
  for (const parent of blocks) {
    // (Words in a line of text wrap around each other, so inline ones are skipped)
    const kids = [...parent.children].filter((k) => shown(k) && !['absolute', 'fixed'].includes(getComputedStyle(k).position) && getComputedStyle(k).display !== 'inline');
    for (let i = 0; i < kids.length; i++) {
      for (let j = i + 1; j < kids.length; j++) {
        if (overlap(kids[i].getBoundingClientRect(), kids[j].getBoundingClientRect()) > 4) out.push('overlapping: ' + name(kids[i]) + ' and ' + name(kids[j]));
      }
    }
  }
  // On the stage: labels and line plot labels stay inside it and clear of each other
  const stage = document.querySelector('.stage').getBoundingClientRect();
  const layer = document.querySelector('.layer:not(.is-off)');
  const marks = layer ? [...layer.querySelectorAll('.lbl, .lp-label, .lp-chip, .lp-times')].filter(shown) : [];
  for (const el of marks) if (!inside(el.getBoundingClientRect(), stage, 2)) out.push('outside the stage: ' + name(el));
  for (let i = 0; i < marks.length; i++) {
    for (let j = i + 1; j < marks.length; j++) {
      if (overlap(marks[i].getBoundingClientRect(), marks[j].getBoundingClientRect()) > 20) out.push('overlapping on the stage: ' + name(marks[i]) + ' and ' + name(marks[j]));
    }
  }
  // Text size
  if (minText) {
    const all = [...document.querySelectorAll('.app *, .timer *')].filter((el) => shown(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    for (const el of all) {
      let size = parseFloat(getComputedStyle(el).fontSize);
      if (!el.closest('svg') && el.offsetWidth) size *= Math.min(1, el.getBoundingClientRect().width / el.offsetWidth);
      if (size < minText - 0.25) out.push('text under ' + minText + ' px (' + size.toFixed(1) + '): ' + name(el));
    }
  }
  return [...new Set(out)];
})()`;

const key = (k) => `document.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, bubbles: true }))`;
const click = (selector) => `document.querySelector(${JSON.stringify(selector)}).click()`;
const cardText = `(() => { const v = document.querySelector('.mode-pane.is-active .card-value'); const f = v?.querySelector('.frac'); return f ? f.getAttribute('aria-label') : (v?.textContent ?? '').trim(); })()`;
const progressText = `document.querySelector('.mode-pane.is-active .progress')?.textContent.trim()`;
// How long until nothing is moving (at most 20 s)
const waitStill = `new Promise((r) => { const t0 = performance.now(); const tick = () => { const t = performance.now() - t0; if ((!window.app.isPlaying() && t > 120) || t > 20000) r(t); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); })`;

// Each mode's main action, and the answer it should leave in the card
const MODES = {
  plot: { act: [key(' ')], answer: cardText, expect: '(3, 5)' },
  patterns: { act: [click('[title="Fill the table"]'), key(' ')], answer: cardText, expect: '× 2' },
  solve: { act: [key(' ')], answer: cardText, expect: '(4, 7)' },
  find: { act: [key(' ')], answer: progressText, expect: '1 of 8 found' },
  missing: { act: [key(' ')], answer: cardText, expect: '(3, 7)' },
  lineplot: { act: [key(' '), key(' ')], answer: cardText, expect: '5/8' },
};
const STORY_MODES = ['plot', 'patterns', 'solve', 'missing', 'lineplot'];

async function load(page, url, { width, height }) {
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  let off;
  const loaded = new Promise((r) => {
    off = page.on((msg) => msg.method === 'Page.loadEventFired' && r());
  });
  await page.send('Page.navigate', { url });
  await Promise.race([loaded, sleep(15000).then(() => { throw new Error(`timed out loading ${url}`); })]);
  off();
  await page.eval(`new Promise((r) => { const t0 = performance.now(); const tick = () => (document.documentElement.classList.contains('ready') || performance.now() - t0 > 4000) ? r() : setTimeout(tick, 30); tick(); })`);
}

async function act(page, steps) {
  for (const step of steps) {
    await page.eval(step);
    await page.eval('new Promise((r) => setTimeout(r, 120))');
  }
  await page.eval('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 150))))');
}

async function shot(page, name) {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'checks', `${name}.png`), Buffer.from(data, 'base64'));
}

async function finish() {
  await removeProfile();
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log('');
  if (failures.length === 0) console.log(`Ready to push (${seconds} s)`);
  else console.log(`Not ready: ${failures.length} ${failures.length === 1 ? 'check' : 'checks'} failed (${seconds} s)`);
  process.exit(failures.length ? 1 : 0);
}

// What a page reports: errors, and requests to other sites
function watch(page) {
  const errors = [];
  const outside = [];
  page.on((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description?.split('\n')[0] ?? msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error' && !/favicon/.test(msg.params.entry.url ?? '')) errors.push(msg.params.entry.text);
    if (msg.method === 'Network.requestWillBeSent') {
      const url = msg.params.request.url;
      if (!url.startsWith(base) && !url.startsWith('data:') && !url.startsWith('about:')) outside.push(url);
    }
  });
  return { outside, takeErrors: () => errors.splice(0, errors.length) };
}

// ---------- 4. Every mode, every size ----------

async function modesAndLayout(page, say) {
  const { outside, takeErrors } = watch(page);

  // The answers, at full speed
  for (const [mode, m] of Object.entries(MODES)) {
    await load(page, `${base}?mode=${mode}&fast&debug`, { width: 1920, height: 1080 });
    await act(page, m.act);
    const got = await page.eval(m.answer);
    const errs = takeErrors();
    say(got === m.expect && !errs.length, `${mode}: main action gives ${JSON.stringify(got)}${got === m.expect ? '' : `, not ${JSON.stringify(m.expect)}`}${errs.length ? `; errors: ${errs.join(' | ')}` : ''}`);
  }

  // Every shortcut in every mode raises no errors
  {
    const KEYS = ['r', 'h', 'h', 'h', 'l', 'z', 's', 'g', 'g', 'j', 'j', 'c', 'C', 'd', 'd', 'm', 'm', '?', 'Escape', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', ' ', ' ', 'p', 'p', 't', 't', 'r', ' ', ' ', ' '];
    const problems = [];
    for (const [i, mode] of Object.keys(MODES).entries()) {
      await load(page, `${base}?mode=${mode}&fast&debug${i % 2 ? '&quadrants=4' : ''}`, { width: 1280, height: 720 });
      await page.eval(`(async () => { for (const k of ${JSON.stringify(KEYS)}) { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey: k === 'C', bubbles: true })); await new Promise((r) => setTimeout(r, 40)); } })()`);
      // and every mode's own number key, from this one
      await page.eval(`(async () => { for (const k of '1234561') { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); await new Promise((r) => setTimeout(r, 60)); } })()`);
      await act(page, []);
      for (const e of takeErrors()) problems.push(`${mode}: ${e}`);
    }
    say(problems.length === 0, `every shortcut in every mode${problems.length ? `:\n          ${problems.slice(0, 8).join('\n          ')}` : ''}`);
  }

  // The largest numbers at three sizes, with a story, in four quadrants, and in light
  const passes = [
    { size: { width: 1920, height: 1080 }, tag: '1920', minText: 14 },
    { size: { width: 1280, height: 720 }, tag: '1280' },
    { size: { width: 1024, height: 768 }, tag: '1024' },
    { size: { width: 1920, height: 1080 }, tag: 'story', query: '&story=1', modes: STORY_MODES },
    { size: { width: 1920, height: 1080 }, tag: 'four', query: '&quadrants=4', modes: ['plot', 'solve', 'find', 'missing'] },
    { size: { width: 1920, height: 1080 }, tag: 'light', query: '&theme=light' },
    // Line plot's other two questions, at the largest and smallest sizes
    { size: { width: 1920, height: 1080 }, tag: 'asks', minText: 14, runs: [['lineplot', '&ask=total', 'total'], ['lineplot', '&ask=spread', 'spread']] },
    { size: { width: 1024, height: 768 }, tag: 'asks', runs: [['lineplot', '&ask=total', 'total-1024'], ['lineplot', '&ask=spread', 'spread-1024']] },
  ];
  for (const pass of passes) {
    const problems = [];
    const runs = pass.runs ?? (pass.modes ?? Object.keys(MODES)).map((mode) => [mode, pass.query ?? '', pass.tag]);
    for (const [mode, query, tag] of runs) {
      await load(page, `${base}?mode=${mode}&worst&fast&debug${query}`, pass.size);
      await act(page, MODES[mode].act);
      const issues = await page.eval(LAYOUT.replace('__MIN_TEXT__', String(pass.minText ?? 0)));
      const errs = takeErrors();
      await shot(page, `${mode}-${tag}`);
      for (const issue of [...errs.map((e) => `error: ${e}`), ...issues]) problems.push(`${mode}${query}: ${issue}`);
    }
    const label = `layout ${pass.tag === 'asks' ? `Line plot's Total and Most minus least at ${pass.size.width} × ${pass.size.height}` : ['story', 'four', 'light'].includes(pass.tag) ? `${pass.tag} at 1920 × 1080` : `${pass.size.width} × ${pass.size.height}`}`;
    say(problems.length === 0, `${label}${problems.length ? `:\n          ${problems.slice(0, 12).join('\n          ')}${problems.length > 12 ? `\n          … and ${problems.length - 12} more` : ''}` : ''}`);
  }
  return outside;
}

// ---------- 5. Timings at Normal speed ----------

async function timings(page, say) {
  const { outside, takeErrors } = watch(page);
  const timed = async (url, steps, limit, label) => {
    await load(page, url, { width: 1920, height: 1080 });
    for (const [i, step] of steps.entries()) {
      await page.eval(step);
      const ms = await page.eval(waitStill);
      say(ms <= limit[i] * 1000, `${label[i]}: ${(ms / 1000).toFixed(1)} s (at most ${limit[i]} s)`);
    }
  };
  await timed(`${base}?mode=plot&worst&debug`, [key(' ')], [4.4], ['longest walk, to (100, 100)']);
  await timed(`${base}?mode=patterns&worst&debug`, [click('[title="Fill the table"]'), key(' ')], [8.5, 8.5], ['Fill of 10 rows', 'Reveal of 10 rows']);
  await timed(`${base}?mode=lineplot&worst&debug`, [key(' '), key(' ')], [6.5, 8.5], ['plotting 12 values', 'share-out of 12 values']);
  await timed(`${base}?mode=missing&worst&debug`, [key(' ')], [6], ['Missing term reveal']);

  // A change in the middle of a walk stops it cleanly
  await load(page, `${base}?mode=plot&worst&debug`, { width: 1920, height: 1080 });
  await page.eval(key(' '));
  await sleep(700);
  await page.eval(key('ArrowDown'));
  await sleep(300);
  const left = await page.eval(`({ chips: document.querySelectorAll('.wchip, .walker').length, points: document.querySelectorAll('.layer[data-layer="plot"] g.pt').length, playing: window.app.isPlaying() })`);
  say(left.chips === 0 && left.points === 1 && !left.playing, `a change mid-walk finishes it cleanly (${left.points} point, ${left.chips} walk parts left)`);

  const errs = takeErrors();
  say(errs.length === 0, `no errors during the timings${errs.length ? `: ${errs.slice(0, 3).join(' | ')}` : ''}`);
  return outside;
}

// The two run side by side, each in its own window; the timings print last
try {
  mkdirSync(join(root, 'checks'), { recursive: true });
  const port = await devtoolsPort();
  const [first, second] = await Promise.all([openPage(port), openPage(port)]);
  const later = [];
  const [outA, outB] = await Promise.all([
    modesAndLayout(first, line),
    timings(second, (ok, text) => later.push([ok, text])),
  ]);
  for (const [ok, text] of later) line(ok, text);
  const outside = [...new Set([...outA, ...outB])];
  line(outside.length === 0, `no requests to other sites${outside.length ? `: ${outside.slice(0, 5).join(', ')}` : ''}`);
  first.close();
  second.close();
} catch (error) {
  line(false, `the browser checks stopped: ${error.message}`);
}

await finish();
