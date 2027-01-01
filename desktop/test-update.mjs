// Opens the packed app, offers it updates from this computer, and checks that it takes good ones and survives bad ones.
// Run "npm run dist" first. It uses the app's real data folder, so it stops if one already exists (set CI=1 to allow it).
import { createPackage, extractAll } from '@electron/asar';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const here = import.meta.dirname, dist = path.join(here, 'dist'), sys = process.platform, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iv-update-'));
const [exe, res, data] = {
  win32: () => [path.join(dist, 'Idle Voyage/Idle Voyage.exe'), path.join(dist, 'Idle Voyage/resources'), path.join(process.env.APPDATA, 'Idle Voyage')],
  darwin: () => { const a = path.join(dist, 'Idle Voyage-darwin-universal/Idle Voyage.app/Contents'); return [path.join(a, 'MacOS/Idle Voyage'), path.join(a, 'Resources'), path.join(os.homedir(), 'Library/Application Support/Idle Voyage')]; },
  linux: () => [path.join(dist, 'Idle Voyage/idle-voyage'), path.join(dist, 'Idle Voyage/resources'), path.join(process.env.XDG_CONFIG_HOME ||= path.join(tmp, 'config'), 'Idle Voyage')]
}[sys]();
if (fs.existsSync(data) && !process.env.CI) { console.log('Stopping: there is already a game saved in', data); process.exit(1); }
fs.rmSync(data, { recursive: true, force: true });
const { version: shipped } = JSON.parse(fs.readFileSync(path.join(here, 'package.json'))), electron = JSON.parse(fs.readFileSync(path.join(here, 'node_modules/electron/package.json'))).version;
const wait = ms => new Promise(r => setTimeout(r, ms)), PORT = 9347;
let bad = 0; const ok = (name, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', name, more); };

// make pretend releases from the real app
const files = {}; let offer = null;
async function release(version, change = () => {}, note = {}) {
  const dir = path.join(tmp, version); extractAll(path.join(res, 'app.asar'), dir);
  const p = path.join(dir, 'package.json'); fs.writeFileSync(p, JSON.stringify({ ...JSON.parse(fs.readFileSync(p)), version })); change(dir);
  const out = path.join(tmp, version + '.asar'); await createPackage(dir, out); const all = fs.readFileSync(out);
  files[version] = all; return { version, electron, size: all.length, sha256: createHash('sha256').update(all).digest('hex'), ...note };
}
const server = http.createServer((q, r) => {
  const m = q.url.match(/^\/download\/v([\d.]+)\/Idle-Voyage-Update\.asar$/);
  if (q.url === '/latest/download/Idle-Voyage-Update.json' && offer) return r.end(JSON.stringify(offer));
  if (m && files[m[1]]) return r.end(files[m[1]]);
  r.statusCode = 404; r.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));

const env = { ...process.env, IDLE_VOYAGE_UPDATES: `http://127.0.0.1:${server.address().port}/` }; delete env.ELECTRON_RUN_AS_NODE;
const open = () => spawn(exe, [`--remote-debugging-port=${PORT}`, '--enable-unsafe-swiftshader'], { env, stdio: process.env.LOUD ? 'inherit' : 'ignore', detached: true }).unref();
async function run(code) {                             // run something in the game's page; undefined when the app isn't there
  try {
    const page = (await (await fetch(`http://127.0.0.1:${PORT}/json`, { signal: AbortSignal.timeout(2000) })).json()).find(t => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl);
    return await new Promise((yes, no) => { setTimeout(no, 4000); ws.onerror = no; ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, returnByValue: true } })); ws.onmessage = e => { ws.close(); yes(JSON.parse(e.data).result?.result?.value); }; });
  } catch {}
}
async function until(code, want, ms = 45000) { let v; for (const end = Date.now() + ms; Date.now() < end; await wait(400)) if (v = await run(code), want instanceof RegExp ? want.test(v || '') : v === want) return v; return v; }
const text = id => `document.getElementById('${id}').textContent`, click = id => run(`document.getElementById('${id}').click()`);
const look = async (id, want) => { let v; for (let i = 0; i < 25; i++) { await click('look'); await wait(700); v = await run(text(id)); if (want.test(v || '')) break; } return v; };   // the button rests for a moment after each answer
const now = v => until(text('verNow'), 'Version ' + v);
const close = async () => { await click('quit'); await until('1', undefined, 15000); await wait(1500); };

try {
  offer = { version: shipped, electron, size: 1, sha256: '0'.repeat(64) };
  open(); ok('starts as installed', await now(shipped) === 'Version ' + shipped);
  ok('says it is up to date', await look('look', /^Up to date$/) === 'Up to date');
  await run('Object.assign(__g(), { gold: 4321 })'); await wait(6000);

  offer = await release('90.0.0', undefined, { sha256: 'a'.repeat(64) }); 
  ok('notices a new version', /90\.0\.0 is out/.test(await look('upText', /90/)), await run(text('upGo')));
  ok('marks the gear', await run("document.getElementById('gear').classList.contains('fresh')") === true);
  await click('upGo'); ok('refuses a file that does not match', /didn’t download/.test(await until(text('upText'), /didn/))); ok('stays on the old version', await run(text('verNow')) === 'Version ' + shipped);

  offer = await release('90.0.1'); await look('upText', /90\.0\.1 is out/); await click('upGo');
  ok('updates and restarts itself', await now('90.0.1') === 'Version 90.0.1'); await wait(1500); ok('keeps the save', await run('__g().gold') === 4321, await run('__g().gold'));
  await wait(4500); await close(); open(); ok('still updated after closing and opening', await now('90.0.1') === 'Version 90.0.1'); await wait(1000);

  offer = await release('90.0.2', d => fs.writeFileSync(path.join(d, 'main.js'), 'throw Error("broken on purpose")')); await look('upText', /90\.0\.2 is out/); await click('upGo'); await wait(4000);
  ok('goes back when an update crashes', await now('90.0.1') === 'Version 90.0.1'); 
  ok('does not offer the crashed one again', await look('upGo', /^Download$/) === 'Download');

  offer = await release('90.0.3', d => fs.writeFileSync(path.join(d, 'game/index.html'), 'nothing here')); await look('upText', /90\.0\.3 is out/); await click('upGo'); await wait(5000);
  ok('goes back when an update shows nothing', await until(text('verNow'), 'Version 90.0.1', 60000) === 'Version 90.0.1'); await wait(1000);

  offer = await release('90.0.4', undefined, { electron: '99.0.0' }); ok('offers a full download when Electron changes', await look('upGo', /^Download$/) === 'Download' && /90\.0\.4/.test(await run(text('upText'))));
  await close(); const copy = path.join(data, 'updates/90.0.1.asar'); fs.writeFileSync(copy, fs.readFileSync(copy).subarray(0, 5000)); open();
  ok('ignores a damaged copy', await now(shipped) === 'Version ' + shipped); ok('save is still there', await run('__g().gold') === 4321); await close();
} catch (e) { console.log('FAIL', e); bad++; }
server.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(bad ? bad + ' failed' : 'all update checks passed'); process.exit(bad ? 1 : 0);
