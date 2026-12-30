const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  onCursor: fn => ipcRenderer.on('cursor', (e, x, y) => fn(x, y)),
  solid: on => ipcRenderer.send('solid', !!on),
  drag: on => ipcRenderer.send('drag', !!on),
  menu: () => ipcRenderer.send('menu')
});
