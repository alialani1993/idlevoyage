const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  onCursor: fn => ipcRenderer.on('cursor', (e, x, y) => fn(x, y)),
  solid: on => ipcRenderer.send('solid', !!on),
  drag: on => ipcRenderer.send('drag', !!on),
  onState: fn => ipcRenderer.on('state', (e, s) => fn(s)),
  resize: step => ipcRenderer.send('resize', step > 0 ? 1 : -1),
  top: on => ipcRenderer.send('top', !!on),
  hide: () => ipcRenderer.send('hide'),
  quit: () => ipcRenderer.send('quit'),
  mini: (on, x, y) => ipcRenderer.send('mini', !!on, +x, +y),
  onFlip: fn => ipcRenderer.on('flip', () => fn()),
  menu: () => ipcRenderer.send('menu')
});
