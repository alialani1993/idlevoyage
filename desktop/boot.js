/* Starts the newest copy of the game. Updates are kept in the app's data folder as <version>.asar, and the copy the app
   was installed with is never touched, so there is always something to go back to. If a new copy crashes, or hasn't
   drawn the game within half a minute, it is dropped and the one before it starts instead. Keep this file small: it only
   changes when someone downloads the whole app again. */
const { app } = require('electron');
const fs = require('original-fs'), path = require('path'), crypto = require('crypto');
const shipped = require('./package.json').version, dir = path.join(app.getPath('userData'), 'updates'), note = path.join(dir, 'current.json');
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const read = () => { try { const s = JSON.parse(fs.readFileSync(note, 'utf8')); return { now: s.now || null, before: s.before || null, bad: Array.isArray(s.bad) ? s.bad : [] }; } catch { return { now: null, before: null, bad: [] }; } };
const write = s => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(note + '.new', JSON.stringify(s)); fs.renameSync(note + '.new', note); } catch {} };
const whole = u => { try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, u.version + '.asar'))).digest('hex') === u.sha256; } catch { return false; } };
const usable = (u, s) => !!u && /^\d+\.\d+\.\d+$/.test(u.version) && newer(u.version, shipped) && u.electron === process.versions.electron && !s.bad.includes(u.version) && whole(u);

function boot() {
  const s = read();
  if (s.now && !s.now.good && s.now.tries >= 3) s.bad.push(s.now.version);
  if (!usable(s.now, s)) { s.now = usable(s.before, s) ? s.before : null; s.before = null; }
  if (!s.now) { if (fs.existsSync(note)) write(s); tidy(s); return require('./main.js'); }
  if (!s.now.good) s.now.tries = (s.now.tries || 0) + 1;
  write(s); tidy(s);
  if (!s.now.good) {
    const drop = e => { console.log('dropping update', s.now.version, e && e.message || ''); s.bad.push(s.now.version); s.now = s.before; s.before = null; write(s); app.relaunch(); app.exit(1); };
    const slow = setTimeout(drop, 30000, { message: 'did not start in time' });
    process.on('uncaughtException', drop); process.on('unhandledRejection', drop);
    global.updateIsGood = () => { clearTimeout(slow); process.off('uncaughtException', drop); process.off('unhandledRejection', drop); s.now.good = true; s.now.tries = 0; write(s); delete global.updateIsGood; };
  }
  require(path.join(dir, s.now.version + '.asar', 'main.js'));
}
function tidy(s) {                                     // drop copies nothing points to any more
  const keep = ['current.json', ...[s.now, s.before].filter(Boolean).map(u => u.version + '.asar')];
  try { for (const f of fs.readdirSync(dir)) if (!keep.includes(f)) fs.rmSync(path.join(dir, f), { force: true }); } catch {}
}
if (app.requestSingleInstanceLock()) boot(); else app.quit();
