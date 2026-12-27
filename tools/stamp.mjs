// Lists the app's files in the service worker and stamps it with a version made from their contents.
// Run it after every change: node tools/stamp.mjs   (add --check to only verify)
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../app/', import.meta.url)), skip = new Set(['sw.js', 'og.png', 'fonts/OFL.txt']);
const walk = dir => readdirSync(app + dir).sort().flatMap(n => { const p = dir + n; return statSync(app + p).isDirectory() ? walk(p + '/') : skip.has(p) ? [] : [p]; });
const files = walk(''), hash = createHash('sha256');
// Line endings differ between Windows and the server that publishes the site, so they do not count.
const text = /\.(js|css|html|svg|webmanifest|txt)$/;
for (const f of files) { const b = readFileSync(app + f); hash.update(f).update(text.test(f) ? b.toString('utf8').replace(/\r\n/g, '\n') : b); }

const before = readFileSync(app + 'sw.js', 'utf8');
const list = ['./', ...files.filter(f => f !== 'index.html')];
const after = before.replace(/const VERSION = .*;/, `const VERSION = '${hash.digest('hex').slice(0, 10)}';`).replace(/const FILES = .*;/, `const FILES = ${JSON.stringify(list)};`);
if (process.argv.includes('--check')) { if (before.replace(/\r\n/g, '\n') !== after.replace(/\r\n/g, '\n')) { console.error('sw.js is out of date: run node tools/stamp.mjs'); process.exit(1); } } else if (before !== after) writeFileSync(app + 'sw.js', after);
