'use strict'
const {ipcMain,protocol,shell,dialog}=require('electron')
const fs=require('node:fs'),path=require('node:path')
const {Readable}=require('node:stream')
const {randomUUID}=require('node:crypto')
const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',avif:'image/avif',mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime',ogv:'video/ogg',wav:'audio/wav',mp3:'audio/mpeg',flac:'audio/flac',ogg:'audio/ogg',m4a:'audio/mp4',aac:'audio/aac',opus:'audio/ogg',pdf:'application/pdf'}
const mime=file=>types[path.extname(file).slice(1).toLowerCase()]||'application/octet-stream'
const local=file=>typeof file==='string'&&path.isAbsolute(file)&&!/^[/\\]{2}/.test(file)&&!file.slice(2).includes(':')
module.exports=(app,windowFor)=>{
  const root=path.join(app.getPath('userData'),'linked-files')
  fs.mkdirSync(root,{recursive:true})
  function resolve(token){
    if(!/^[a-f0-9-]{36}$/.test(token))throw Error('Missing link')
    return fs.readFileSync(path.join(root,token),'utf8')
  }
  app.whenReady().then(()=>protocol.handle('starling-file',async request=>{
    try{
      const file=resolve(new URL(request.url).hostname)
      const {size}=await fs.promises.stat(file)
      const headers={'Content-Type':mime(file),'Access-Control-Allow-Origin':'*','Accept-Ranges':'bytes','Content-Security-Policy':"default-src 'none'"}
      const range=request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/)
      const start=range?+range[1]:0,end=Math.min(size-1,range?.[2]?+range[2]:size-1)
      if(!size)return new Response(null,{headers})
      if(end<start)return new Response(null,{status:416})
      if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
      headers['Content-Length']=String(end-start+1)
      return new Response(Readable.toWeb(fs.createReadStream(file,{start,end})),{headers,status:range?206:200})
    }catch{return new Response(null,{status:404})}
  }))
  ipcMain.handle('file',async(event,op,arg,mode)=>{
    if(event.sender!==windowFor()?.webContents||event.senderFrame!==event.sender.mainFrame)return
    if(op==='list'){
      const dir=arg||app.getPath('home')
      if(!local(dir))throw Error('Choose a local folder')
      const places=['home','desktop','documents','downloads','pictures','music','videos'].map(k=>[k,app.getPath(k)])
      if(process.platform==='win32')for(const c of 'CDEFGHIJKLMNOPQRSTUVWXYZ')if(fs.existsSync(c+':\\'))places.push([c+':',c+':\\'])
      const entries=(await fs.promises.readdir(dir,{withFileTypes:true})).filter(d=>!d.name.startsWith('.')&&(d.isFile()||d.isDirectory()))
        .map(d=>({name:d.name,dir:d.isDirectory(),path:path.join(dir,d.name)}))
        .sort((a,b)=>b.dir-a.dir||a.name.localeCompare(b.name,undefined,{numeric:true}))
      return {dir,parent:path.dirname(dir),entries,places}
    }
    if(op==='import'&&local(arg)){
      const stat=await fs.promises.stat(arg)
      if(!stat.isFile())throw Error('Choose a file')
      const result={name:path.basename(arg),type:mime(arg),size:stat.size}
      if(mode==='link'||mode!=='embed'&&stat.size>16*1024**2){
        result.token=randomUUID()
        await fs.promises.writeFile(path.join(root,result.token),arg,{flag:'wx'})
      }else{
        if(stat.size>128*1024**2)throw Error('Link files over 128 MB')
        result.data='data:'+result.type+';base64,'+(await fs.promises.readFile(arg)).toString('base64')
      }
      return result
    }
    if(op==='code'){
      const hl=require('highlight.js')
      return hl.getLanguage(mode)?hl.highlight(arg.slice(0,80000),{language:mode}).value:null
    }
    if(op==='extract'){
      const dest=await dialog.showSaveDialog(windowFor(),{defaultPath:path.basename(arg)})
      if(!dest.canceled)await fs.promises.writeFile(dest.filePath,Buffer.from(mode.split(',')[1],'base64'))
      return
    }
    if(op==='open'){
      if(mode==='token')arg=resolve(arg)
      if(/^https?:\/\//i.test(arg)){
        const url=new URL(arg)
        if(['https:','http:'].includes(url.protocol))await shell.openExternal(url.href)
        return true
      }
      if(!local(arg))return false
      const stat=await fs.promises.stat(arg)
      if(!stat.isDirectory()&&!/\.(png|jpe?g|gif|webp|bmp|avif|mp4|m4v|webm|mov|ogv|wav|mp3|flac|ogg|m4a|aac|opus|pdf|txt|md|csv|docx|xlsx|pptx|glb|obj|stl)$/i.test(arg)){
        shell.showItemInFolder(arg)
        return true
      }
      const result=await dialog.showMessageBox(windowFor(),{type:'question',message:'Open with the default app?',detail:arg,buttons:['Cancel','Open'],cancelId:0,defaultId:0})
      return !result.response||!(await shell.openPath(arg))
    }
  })
}
