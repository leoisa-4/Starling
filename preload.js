const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('book', {
  library: (op,id,value) => ipcRenderer.sendSync('library',op,id,value),
  transfer: (op,id) => ipcRenderer.invoke('transfer',op,id),
  fullscreen: () => ipcRenderer.send('fullscreen'),
  onFullscreen: callback => ipcRenderer.on('fullscreen-state',(_,value)=>callback(value)),
  copy: data => ipcRenderer.invoke('copy',data),
  clipboard: plain => ipcRenderer.invoke('clipboard',plain),
  export: (name, svg) => ipcRenderer.invoke('export',name,svg),
})
