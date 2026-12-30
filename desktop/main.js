const { app, BrowserWindow, Menu, Tray, ipcMain, screen, globalShortcut, nativeImage } = require('electron');
const fs = require('fs'), path = require('path');

// the game at 100%. It needs 700 of height; the rest is see-through room for the hold to open into
const BASE = { w: 460, h: 1000, need: 700, open: 900 };
const SCALES = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6];
// the mini version is only the wheel, drawn in a square of 320 and scaled to one of these sizes
const MINI = 320, MINIS = [160, 190, 220, 260, 300, 360, 440];
const HIDE_KEY = 'Control+Alt+P';
let win, tray, ignoring = null, drag = null, last = '', idle = 0;

/* ---------- remembered settings ---------- */
const file = () => path.join(app.getPath('userData'), 'window.json');
let set = { scale: 1, top: true, mini: false, small: 220 };
const load = () => { try { set = { ...set, ...JSON.parse(fs.readFileSync(file(), 'utf8')) }; } catch {} if (!SCALES.includes(set.scale)) set.scale = 1; if (!MINIS.includes(set.small)) set.small = 220; };
const keep = () => { try { fs.writeFileSync(file(), JSON.stringify(set)); } catch {} };

/* ---------- size and place ---------- */
const area = p => (p ? screen.getDisplayNearestPoint(p) : screen.getPrimaryDisplay()).workArea;
const most = a => a.height / BASE.need, zoomFor = a => Math.min(set.scale, most(a));
let zoom = 1;
function place(x, y) {
  if (set.mini) {
    const n = set.small, ok = Number.isFinite(x) && Number.isFinite(y), a = area(ok ? { x: x + n / 2, y: y + n / 2 } : null);
    if (!ok) { x = a.x + a.width - n - 16; y = a.y + a.height - n - 16; }
    const hold = (v, from, size) => Math.round(Math.min(from + size - n / 2, Math.max(from - n / 2, v)));   // half may hang off the edge
    zoom = n / MINI;
    return { x: hold(x, a.x, a.width), y: hold(y, a.y, a.height), width: n, height: n };
  }
  const known = Number.isFinite(x) && Number.isFinite(y), a = area(known ? { x: x + 100, y: y + 100 } : null);
  zoom = zoomFor(a);
  const width = Math.round(BASE.w * zoom), height = Math.round(Math.min(BASE.h * zoom, a.height));
  if (!known) { x = a.x + a.width - width - 24; y = a.y + a.height - Math.min(a.height, Math.round(BASE.open * zoom)); }
  // keep the middle of the compass on a screen
  x = Math.round(Math.min(a.x + a.width - width / 2, Math.max(a.x - width / 2, x)));
  y = Math.round(Math.min(a.y + a.height - 300 * zoom, Math.max(a.y - 200 * zoom, y)));
  return { x, y, width, height };
}
function settle(x, y) {
  const b = place(x, y);
  win.setBounds(b); win.webContents.setZoomFactor(zoom);
  if (set.mini) { set.mx = b.x; set.my = b.y; } else { set.x = b.x; set.y = b.y; }
  keep(); tell();
}
function tell() {                                      // what the gear panel and the hold need to know
  const b = win.getBounds(), a = area({ x: b.x + b.width / 2, y: b.y + 200 });
  win.webContents.send('state', { mini: set.mini, scale: zoom, min: SCALES[0], max: Math.min(SCALES[SCALES.length - 1], most(a)), top: set.top, room: Math.min(b.height, a.y + a.height - b.y) / zoom });
}
// the compass stays put when the window swaps between the full view and the mini version.
// Opening up from a corner has to shift to fit the screen, so shrinking again goes back to that corner.
let moved = true;
function mini(on, x, y) {
  if (on === set.mini) return tell();
  const b = win.getBounds(), cx = b.x + x * zoom, cy = b.y + y * zoom;
  set.mini = on;
  if (on) {
    set.wx = x; set.wy = y;
    if (moved || !Number.isFinite(set.mx)) settle(cx - set.small / 2, cy - set.small / 2); else settle(set.mx, set.my);
  } else {
    const a = area({ x: cx, y: cy }), z = zoomFor(a), fit = (v, from, size, n) => Math.max(from, Math.min(from + size - n, v));
    settle(fit(cx - (set.wx || 230) * z, a.x, a.width, BASE.w * z), fit(cy - (set.wy || 235) * z, a.y, a.height, BASE.need * z));
  }
  moved = false; menu();
}
function sizeTo(n) { const b = win.getBounds(), d = (b.width - n) / 2; set.small = n; settle(b.x + d, b.y + d); menu(); }
function resize(step) {                                // grow or shrink around the cursor, so the button stays under it
  if (set.mini) return;
  const b = win.getBounds(), p = screen.getCursorScreenPoint(), was = zoom, a = area(p);
  const next = step > 0 ? SCALES.find(s => s > was + 0.001) : [...SCALES].reverse().find(s => s < was - 0.001);
  if (!next || (step > 0 && was >= most(a) - 0.001)) return;
  set.scale = next; const z = zoomFor(a), inside = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
  const cx = inside ? p.x : b.x + b.width / 2, cy = inside ? p.y : b.y + 235 * was;
  settle(cx - (cx - b.x) * z / was, cy - (cy - b.y) * z / was); menu();
}
function onTop(on) { set.top = on; win.setAlwaysOnTop(on); keep(); tell(); menu(); }

/* ---------- click-through ----------
   A window can only take the mouse everywhere or nowhere. So about 30 times a second we ask the
   game whether the spot under the cursor is solid, and switch the whole window to match. */
function ignore(on) { if (on === ignoring || !win) return; ignoring = on; win.setIgnoreMouseEvents(on); }
function watch() {
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  const p = screen.getCursorScreenPoint();
  if (drag) return;
  const b = win.getBounds(), x = p.x - b.x, y = p.y - b.y;
  if (x < 0 || y < 0 || x >= b.width || y >= b.height) { if (last) win.webContents.send('cursor', -1, -1); last = ''; return ignore(true); }
  const key = x + ',' + y;
  if (key === last && ++idle < 5) return;              // still ask now and then: the wheel turns under a resting cursor
  last = key; idle = 0;
  win.webContents.send('cursor', x / zoom, y / zoom);
}
function follow() {                                    // the rim is being dragged: move the window with the cursor
  if (!drag || !win) return;
  const p = screen.getCursorScreenPoint();
  win.setBounds({ x: drag.x + p.x - drag.px, y: drag.y + p.y - drag.py, width: drag.width, height: drag.height });
}

/* ---------- menu ---------- */
const toggle = () => { if (win.isVisible()) win.hide(); else { win.showInactive(); ignoring = null; ignore(true); } menu(); };
function menu() {
  const m = Menu.buildFromTemplate([
    { label: win.isVisible() ? 'Lay low (hide)' : 'Show the ship', accelerator: HIDE_KEY, registerAccelerator: false, click: toggle },
    { type: 'separator' },
    { label: 'Keep on top', type: 'checkbox', checked: set.top, click: i => onTop(i.checked) },
    { label: 'Mini version', type: 'checkbox', checked: set.mini, click: () => win.webContents.send('flip') },
    { label: 'Size', submenu: set.mini ? MINIS.map(n => ({ label: n + ' px', type: 'radio', checked: set.small === n, click: () => sizeTo(n) })) : SCALES.map(s => ({ label: Math.round(s * 100) + '%', type: 'radio', checked: set.scale === s, click: () => { set.scale = s; const b = win.getBounds(); settle(b.x, b.y); menu(); } })) },
    { label: 'Bring back to the corner', click: () => { settle(); moved = true; if (!win.isVisible()) toggle(); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]);
  if (tray) tray.setContextMenu(m);
  return m;
}

function start() {
  load();
  win = new BrowserWindow({
    ...(set.mini ? place(set.mx, set.my) : place(set.x, set.y)), title: 'Idle Voyage', icon: path.join(__dirname, 'icon.png'), show: false,
    transparent: true, backgroundColor: '#00000000', frame: false, thickFrame: false, hasShadow: false,
    resizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: set.top,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
  });
  ignore(true);
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('did-finish-load', () => { win.webContents.setZoomFactor(zoom); win.showInactive(); menu(); setTimeout(() => win && tell(), 300); });
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(__dirname, 'game', 'index.html'), set.mini ? { hash: 'mini' } : {});
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32 }));
  tray.setToolTip('Idle Voyage'); tray.on('click', toggle); menu();
  globalShortcut.register(HIDE_KEY, toggle);
  setInterval(watch, 33); setInterval(follow, 12);
  screen.on('display-removed', () => win && settle(...(set.mini ? [set.mx, set.my] : [set.x, set.y])));
  screen.on('display-metrics-changed', () => win && settle(...(set.mini ? [set.mx, set.my] : [set.x, set.y])));
}

const mine = e => win && e.sender === win.webContents;
ipcMain.on('solid', (e, on) => { if (mine(e) && !drag) ignore(!on); });
ipcMain.on('drag', (e, on) => {
  if (!mine(e)) return;
  if (on) { const p = screen.getCursorScreenPoint(); drag = { ...win.getBounds(), px: p.x, py: p.y }; }
  else if (drag) { follow(); drag = null; moved = true; const b = win.getBounds(); settle(b.x, b.y); }
});
ipcMain.on('resize', (e, step) => { if (mine(e)) resize(step); });
ipcMain.on('mini', (e, on, x, y) => { if (mine(e) && Number.isFinite(x) && Number.isFinite(y)) mini(!!on, x, y); });
ipcMain.on('top', (e, on) => { if (mine(e)) onTop(on); });
ipcMain.on('hide', e => { if (mine(e) && win.isVisible()) toggle(); });
ipcMain.on('quit', e => { if (mine(e)) app.quit(); });
ipcMain.on('menu', e => { if (mine(e)) menu().popup({ window: win }); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win && !win.isVisible()) toggle(); });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.whenReady().then(start);
}
