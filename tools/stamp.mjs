// Run before every push: node tools/stamp.mjs
// (node tools/check.mjs runs it for you.)
//
// GitHub Pages lets a browser keep CSS and JS files for 10 minutes. Without
// this, a teacher who opens the app just after a change can get the new page
// with the old styles and code: half-updated and broken. This gives every
// CSS and JS file a version in its address (?v=...), so a new page always
// loads its own files.
//
// The import map lists every module under js/ with the version, so the
// modules' own imports (./stage.js and so on) get it too. A new module file
// is picked up the next time this runs.

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

export function makeVersion(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}`;
}

export function modules(dir = join(root, 'js')) {
  return readdirSync(dir).sort().flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return modules(path);
    return name.endsWith('.js') ? [relative(root, path).split('\\').join('/')] : [];
  });
}

function stampFile(file, edits) {
  const path = join(root, file);
  let text = readFileSync(path, 'utf8');
  for (const [pattern, replacement] of edits) {
    if (!pattern.test(text)) throw new Error(`${file}: nothing matches ${pattern}`);
    text = text.replace(pattern, replacement);
  }
  writeFileSync(path, text);
}

export function stamp(version = makeVersion()) {
  const map = {
    imports: Object.fromEntries(modules().map((file) => [`./${file}`, `./${file}?v=${version}`])),
  };
  const mapTag = `<script type="importmap">\n${JSON.stringify(map, null, 2)}\n</script>`;
  const css = [/href="css\/styles\.css(\?v=[^"]*)?"/, `href="css/styles.css?v=${version}"`];
  stampFile('index.html', [
    css,
    [/<script type="importmap">[\s\S]*?<\/script>/, mapTag],
    [/src="js\/main\.js(\?v=[^"]*)?"/, `src="js/main.js?v=${version}"`],
  ]);
  stampFile('help.html', [css]);
  return { version, count: Object.keys(map.imports).length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { version, count } = stamp(process.argv[2]);
  console.log(`stamped ${version}: ${count} modules`);
}
