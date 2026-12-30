const { app, BrowserWindow, Menu, Tray, ipcMain, screen, globalShortcut, nativeImage } = require('electron');
const fs = require('fs'), path = require('path');

const BASE = { w: 460, h: 800 };                       // game size at 100%
const SIZES = { Small: 0.75, Medium: 1, Large: 1.25 };
const HIDE_KEY = 'Control+Alt+P';
let win, tray, ignoring = null, drag = null, last = '', idle = 0;

/* ---------- remembered settings ---------- */
const file = () => path.join(app.getPath('userData'), 'window.json');
let set = { size: 'Medium', top: true };
const load = () => { try { set = { ...set, ...JSON.parse(fs.readFileSync(file(), 'utf8')) }; } catch {} if (!SIZES[set.size]) set.size = 'Medium'; };
const keep = () => { try { fs.writeFileSync(file(), JSON.stringify(set)); } catch {} };

/* ---------- size and place ---------- */
const area = p => (p ? screen.getDisplayNearestPoint(p) : screen.getPrimaryDisplay()).workArea;
const zoomFor = a => Math.min(SIZES[set.size], a.height / BASE.h);
let zoom = 1;
function place(x, y) {
  const known = Number.isFinite(x) && Number.isFinite(y), a = area(known ? { x: x + 100, y: y + 100 } : null);
  zoom = zoomFor(a);
  const width = Math.round(BASE.w * zoom), height = Math.round(BASE.h * zoom);
  if (!known) { x = a.x + a.width - width - 24; y = a.y + a.height - height; }
  // keep the middle of the compass on a screen
  x = Math.round(Math.min(a.x + a.width - width / 2, Math.max(a.x - width / 2, x)));
  y = Math.round(Math.min(a.y + a.height - height / 2, Math.max(a.y - height * 0.2, y)));
  return { x, y, width, height };
}
function settle(x, y) {
  const b = place(x, y);
  win.setBounds(b); win.webContents.setZoomFactor(zoom);
  set.x = b.x; set.y = b.y; keep();
}

/* ---------- click-through ----------
   A window can only take the mouse everywhere or nowhere. So about 30 times a second we ask the
   game whether the spot under the cursor is solid, and switch the whole window to match. */
function ignore(on) { if (on === ignoring || !win) return; ignoring = on; win.setIgnoreMouseEvents(on); }
function watch() {
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  const p = screen.getCursorScreenPoint();
  if (drag) return;
  const b = win.getBounds(), x = p.x - b.x, y = p.y - b.y;
  if (x < 0 || y < 0 || x >= b.width || y >= b.height) { last = ''; return ignore(true); }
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
    { label: 'Keep on top', type: 'checkbox', checked: set.top, click: i => { set.top = i.checked; win.setAlwaysOnTop(set.top); keep(); } },
    { label: 'Size', submenu: Object.keys(SIZES).map(s => ({ label: s, type: 'radio', checked: set.size === s, click: () => { set.size = s; const b = win.getBounds(); settle(b.x, b.y); menu(); } })) },
    { label: 'Bring back to the corner', click: () => { settle(); if (!win.isVisible()) toggle(); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]);
  if (tray) tray.setContextMenu(m);
  return m;
}

function start() {
  load();
  win = new BrowserWindow({
    ...place(set.x, set.y), title: 'Idle Voyage', icon: path.join(__dirname, 'icon.png'), show: false,
    transparent: true, backgroundColor: '#00000000', frame: false, thickFrame: false, hasShadow: false,
    resizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: set.top,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
  });
  ignore(true);
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('did-finish-load', () => { win.webContents.setZoomFactor(zoom); win.showInactive(); menu(); });
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(__dirname, 'game', 'index.html'));
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32 }));
  tray.setToolTip('Idle Voyage'); tray.on('click', toggle); menu();
  globalShortcut.register(HIDE_KEY, toggle);
  setInterval(watch, 33); setInterval(follow, 12);
  screen.on('display-removed', () => win && settle(set.x, set.y));
  screen.on('display-metrics-changed', () => win && settle(set.x, set.y));
}

const mine = e => win && e.sender === win.webContents;
ipcMain.on('solid', (e, on) => { if (mine(e) && !drag) ignore(!on); });
ipcMain.on('drag', (e, on) => {
  if (!mine(e)) return;
  if (on) { const p = screen.getCursorScreenPoint(); drag = { ...win.getBounds(), px: p.x, py: p.y }; }
  else if (drag) { follow(); drag = null; const b = win.getBounds(); settle(b.x, b.y); }
});
ipcMain.on('menu', e => { if (mine(e)) menu().popup({ window: win }); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win && !win.isVisible()) toggle(); });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.whenReady().then(start);
}
