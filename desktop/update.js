/* Looks for a newer release on GitHub, and fetches it when the player asks. A release carries two small files for this:
   Idle-Voyage-Update.json says which version it is, and Idle-Voyage-Update.asar is the game itself. boot.js starts it.
   When a release needs a newer Electron, the whole app has to be downloaded again, so the button opens that page instead. */
const { app, net, shell } = require('electron');
const fs = require('original-fs'), path = require('path'), crypto = require('crypto');
const here = require('./package.json').version, MB = 1048576;
const test = process.env.IDLE_VOYAGE_UPDATES || '';    // tests may point at this computer, and nowhere else
const BASE = /^http:\/\/127\.0\.0\.1:\d{2,5}\/$/.test(test) ? test : 'https://github.com/alialani1993/idlevoyage/releases/';
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

module.exports = changed => {
  const dir = path.join(app.getPath('userData'), 'updates'), note = path.join(dir, 'current.json');
  const read = () => { try { return JSON.parse(fs.readFileSync(note, 'utf8')); } catch { return {}; } };
  let found = null, state = { phase: 'idle', here };
  const say = (phase, more = {}) => { state = { phase, here, version: found ? found.version : '', ...more }; changed(state); };

  async function check() {
    if (['checking', 'getting', 'ready'].includes(state.phase)) return state;
    say('checking');
    try {
      const r = await net.fetch(BASE + 'latest/download/Idle-Voyage-Update.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw Error('HTTP ' + r.status);
      const m = JSON.parse((await r.text()).slice(0, 4000));
      if (!/^\d+\.\d+\.\d+$/.test(m.version) || !/^[0-9a-f]{64}$/.test(m.sha256) || typeof m.electron !== 'string' || !(m.size > 0 && m.size < 60 * MB)) throw Error('unreadable release');
      found = newer(m.version, here) ? m : null;
      if (!found) say('latest');
      else say(m.electron === process.versions.electron && !(read().bad || []).includes(m.version) ? 'found' : 'manual');
    } catch (e) { console.log('update check:', e.message); say(found ? 'found' : 'unknown'); }
    return state;
  }

  async function get() {
    if (state.phase === 'manual') return shell.openExternal('https://github.com/alialani1993/idlevoyage/releases/latest');
    if (!found || !['found', 'failed'].includes(state.phase)) return;
    const m = found; say('getting', { part: 0 });
    try {
      const r = await net.fetch(`${BASE}download/v${m.version}/Idle-Voyage-Update.asar`, { cache: 'no-store', signal: AbortSignal.timeout(300000) });
      if (!r.ok) throw Error('HTTP ' + r.status);
      const bits = []; let size = 0, told = 0;
      for await (const b of r.body) { size += b.length; if (size > m.size) throw Error('wrong size'); bits.push(b); if (size / m.size - told > .05) say('getting', { part: told = size / m.size }); }
      const all = Buffer.concat(bits);
      if (size !== m.size || crypto.createHash('sha256').update(all).digest('hex') !== m.sha256) throw Error('the file does not match the release');
      fs.mkdirSync(dir, { recursive: true });
      const to = path.join(dir, m.version + '.asar'); fs.writeFileSync(to + '.part', all); fs.renameSync(to + '.part', to);
      const s = read(), before = s.now && s.now.good ? s.now : null;
      fs.writeFileSync(note + '.new', JSON.stringify({ now: { version: m.version, sha256: m.sha256, electron: m.electron, tries: 0, good: false }, before, bad: s.bad || [] })); fs.renameSync(note + '.new', note);
      say('ready');
    } catch (e) { console.log('update download:', e.message); say('failed'); }
  }
  return { check, get, state: () => state };
};
