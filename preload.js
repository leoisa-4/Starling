const {contextBridge, ipcRenderer, webUtils} = require('electron')
contextBridge.exposeInMainWorld('book', {
  file: (op,...args)=>ipcRenderer.invoke('file',op,...args),
  dropped: file=>webUtils.getPathForFile(file),
  library: (op,id,value) => ipcRenderer.sendSync('library',op,id,value),
  transfer: (op,id) => ipcRenderer.invoke('transfer',op,id),
  fullscreen: () => ipcRenderer.send('fullscreen'),
  onFullscreen: callback => ipcRenderer.on('fullscreen-state',(_,value)=>callback(value)),
  copy: data => ipcRenderer.invoke('copy',data),
  clipboard: plain => ipcRenderer.invoke('clipboard',plain),
  export: (name, svg) => ipcRenderer.invoke('export',name,svg),
})
