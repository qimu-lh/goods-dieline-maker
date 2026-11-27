// 向渲染进程暴露的最小 API（contextIsolation）
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('moa', {
  isElectron: true,
  platform: process.platform,
  setTitleBar: (color, symbol) => ipcRenderer.send('moa:titlebar', { color, symbol }),
});
