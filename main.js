const {app, BrowserWindow, ipcMain, Menu, dialog, clipboard} = require('electron')
const path = require('node:path')
const fs = require('node:fs')

if (process.env.STARLING_TEST_DIR) app.setPath('userData', process.env.STARLING_TEST_DIR)
if (!app.requestSingleInstanceLock()) app.quit()
else {
  let win
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  const library=require('./library')(app.getPath('userData'))
  ipcMain.on('fullscreen', () => win.setFullScreen(!win.isFullScreen()))
  ipcMain.handle('clipboard', (_,plain) => {
    const text=clipboard.readText()
    const html=plain&&text?'':clipboard.readHTML()
    // Spreadsheet apps often include a bitmap of the same range.
    if(plain||/<table[\s>]/i.test(html)||text.includes('\t')) return {text,html}
    const image=clipboard.readImage()
    return {text,html,image:image.isEmpty()?null:image.toDataURL()}
  })
  ipcMain.handle('export', async (event, name, svg) => {
    const target=process.env.STARLING_TEST_DIR
      ? path.join(app.getPath('userData'),'export.svg')
      : (await dialog.showSaveDialog(win, {
          defaultPath:name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'.svg',
          filters:[{name:'SVG drawing',extensions:['svg']}]
        })).filePath
    if(!target) return
    try {
      await fs.promises.writeFile(target,svg)
    } catch (err) { dialog.showErrorBox('Export failed',err.message) }
  })
  ipcMain.on('library',(event,op,id,value)=>{
    try { event.returnValue=library.action(op,id,value) }
    catch { event.returnValue={error:true} }
  })
  ipcMain.handle('transfer',async(event,op,id)=>{
    const test=process.env.STARLING_TEST_DIR
    const filters=[{name:'Editable Starling sketch',extensions:['starling']}]
    const testPath=test&&path.join(test,'export.starling')
    try {
      if(op==='import'){
        const source=testPath||(await dialog.showOpenDialog(win,{filters,properties:['openFile']})).filePaths[0]
        if(source) return library.importFile(source)
      } else if(op==='export'){
        const name=library.action('read',id).name.replace(/[^\p{L}\p{N} _-]/gu,'_')
        const target=testPath||(await dialog.showSaveDialog(win,{filters,defaultPath:name+'.starling'})).filePath
        if(target){
          library.exportFile(id,target)
          return true
        }
      }
    } catch { return {error:true} }
  })
  function open() {
    const icon=app.isPackaged ? path.join(__dirname,'starling.png') :
      require('electron').nativeImage.createFromBuffer(
        new (require('@resvg/resvg-js').Resvg)(fs.readFileSync(path.join(__dirname,'starling.svg'))).render().asPng()
      )
    win = new BrowserWindow({
      icon, width: 1360, height: 860, minWidth: 720, minHeight: 480,
      backgroundColor:'#0e1327', titleBarStyle:'hidden',
      titleBarOverlay:{color:'#00000000', symbolColor:'#e4e6ff', height:44},
      webPreferences:{preload:path.join(__dirname,'preload.js'), sandbox:true, contextIsolation:true}
    })
    win.webContents.setWindowOpenHandler(() => ({action:'deny'}))
    for (const event of ['enter-full-screen','leave-full-screen'])
      win.on(event,()=>win.webContents.send('fullscreen-state',win.isFullScreen()))
    win.webContents.on('will-navigate', e => e.preventDefault())
    win.loadFile('index.html')
    win.on('closed', () => { win = null })
  }
  app.whenReady().then(() => {
    if(process.platform==='win32') app.setAppUserModelId('leoisa-4.Starling')
    Menu.setApplicationMenu(null)
    open()
    app.on('activate', () => { if (!win) open() })
  })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
