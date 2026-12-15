const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('book', {
  read: () => ipcRenderer.sendSync('read'),
  fullscreen: () => ipcRenderer.send('fullscreen'),
  onFullscreen: callback => ipcRenderer.on('fullscreen-state',(_,value)=>callback(value)),
  pasteImage: () => ipcRenderer.invoke('paste-image'),
  export: (name, svg) => ipcRenderer.invoke('export',name,svg),
  save: data => ipcRenderer.sendSync('save', data)
})
