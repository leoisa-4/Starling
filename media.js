'use strict'
const fileViews=new Map()
const fileApi=(...args)=>window.book.file(...args)
const sourceOf=f=>f.data||'starling-file://'+f.token+'/content'
const clockTime=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
function node(tag,parent,cls,text){
  const child=document.createElement(tag)
  if(cls)child.className=cls
  if(text!==undefined)child.textContent=text
  parent.append(child)
  return child
}
function button(parent,label,fn,title=label){
  const b=node('button',parent,'',label)
  b.title=title
  b.onclick=fn
  return b
}
async function openExternal(value,token=false){
  try{
    if(!value||!await fileApi('open',value,token?'token':'path'))toast('File unavailable')
  }catch{toast('Could not open link')}
}
let folderRequest=0
async function browse(folder){
  const request=++folderRequest
  try{
    const data=await fileApi('list',folder)
    if(request!==folderRequest)return
    $('folder').value=data.dir
    $('upDir').onclick=()=>browse(data.parent)
    $('locations').replaceChildren()
    for(const [name,path] of data.places)button($('locations'),name,()=>browse(path))
    $('entries').replaceChildren()
    for(const entry of data.entries){
      const b=button($('entries'),entry.name,()=>{
        if(entry.dir)return browse(entry.path)
        $('explorer').close()
        importFiles([entry.path],innerWidth/2,innerHeight/2,$('storage').value)
      })
      icon(b,entry.dir?'folder-open':'file')
    }
    $('entries').scrollTop=0
    if(!data.entries.length)$('entries').textContent='Empty folder'
  }catch{$('entries').textContent='Cannot read this folder. Choose another location.'}
}
function kindOf(f){
  const ext=f.name.split('.').pop().toLowerCase()
  if(/^(image|audio|video)\//.test(f.type))return f.type.split('/')[0]
  if(ext==='pdf')return 'pdf'
  if(['glb','gltf','stl','obj'].includes(ext))return 'model'
  if(/^(txt|md|markdown|csv|log|json|xml|yml|yaml|js|ts|jsx|tsx|py|rb|java|cpp|h|c|cs|rs|go|lua|css|html|sql|sh|php|swift|kt|ps1)$/.test(ext))return 'text'
  return 'other'
}
async function importFiles(paths,x,y,mode='auto'){
  const id=activeId
  finishText();closePanels();closeFind()
  for(const path of paths){
    try{
      const unknown=kindOf({name:path,type:'application/octet-stream'})==='other'
      const external=unknown&&!/\.(png|jpe?g|gif|webp|bmp|avif|mp4|m4v|webm|mov|ogv|wav|mp3|flac|ogg|m4a|aac|opus)$/i.test(path)
      const f=await fileApi('import',path,mode==='auto'&&external?'link':mode)
      f.kind=kindOf(f)
      if(id!==activeId)return
      await placeFile(f,x,y,id)
      x+=32;y+=32
    }catch(error){toast(error.message.includes('128 MB')?'Link files over 128 MB':'Could not import file')}
  }
}
async function placeFile(f,x,y,id){
  let [w,h]=({audio:[440,112],video:[540,304],pdf:[440,586],model:[460,360],text:[480,380],other:[330,72]})[f.kind]||[420,300]
  if(f.kind==='image'){
    const img=new Image()
    img.src=sourceOf(f)
    await img.decode()
    w=img.naturalWidth;h=img.naturalHeight
  }
  if(activeId!==id||gesture||$('library').open)return toast('Import interrupted')
  finishText()
  const scale=Math.min(1,innerWidth*.7/w,innerHeight*.72/h)/cam.z
  const [a,b]=point(x,y)
  const item={id:uid(),x:a-w*scale/2,y:b-h*scale/2,w,h,scale,file:f}
  if(f.kind==='image'&&f.data&&/^image\/(png|jpeg|webp)$/.test(f.type)){item.image=f.data;delete item.file}
  choose('select')
  selected.add(item.id)
  replace([...state.items,item])
}
function releaseFiles(){
  const live=new Map(state.items.filter(i=>i.file).map(i=>[i.id,i.file]))
  for(const [id,v] of fileViews){
    if(live.get(id)===v.file)continue
    v.dead=true
    v.player?.pause()
    v.dispose?.()
    fileViews.delete(id)
  }
}
function drawFile(g,item,live){
  const {file:f,w,h,id}=item
  if(f.kind==='image'){
    svg('image',{href:live||f.data?sourceOf(f):'',width:w,height:h},g)
    return
  }
  svg('rect',{width:w,height:h,fill:'#171d34',rx:12},g)
  svg('text',{x:14,y:32,fill:'#dbd9ff','font-size':15},g).textContent=f.name.slice(0,35)
  if(!live)return
  const host=svg('foreignObject',{width:w,height:h},g)
  let v=fileViews.get(id)
  if(v){
    const playing=v.player&&!v.player.paused
    host.append(v.root)
    if(playing)v.player.play().catch(()=>{})
    return
  }
  v={id,file:f,root:node('div',host,'media '+f.kind)}
  fileViews.set(id,v)
  const bar=node('div',v.root,'mediaBar')
  v.bar=bar
  const fail=()=>{
    if(v.dead||v.root.classList.contains('failed'))return
    v.root.classList.add('failed')
    node('div',v.root,'unavailable','Preview unavailable · '+f.name)
  }
  if(f.kind==='video'||f.kind==='audio')transport(v,fail)
  else if(f.kind==='other'){
    button(bar,'↗  '+f.name,()=>f.token?openExternal(f.token,true):fileApi('extract',f.name,f.data),f.token?'Open original':'Save a copy')
  }else if(['pdf','text','model'].includes(f.kind)){
    import('./viewer.mjs').then(m=>m.viewer(v,{node,button,fileApi,src:sourceOf(f),pull,toast})).catch(fail)
  }
}
function pull(e,canvas){
  e.preventDefault();e.stopPropagation()
  const id=activeId
  const ghost=$('ghost')
  ghost.textContent='Drop frame'
  ghost.hidden=false
  const move=p=>Object.assign(ghost.style,{left:p.clientX+10+'px',top:p.clientY+10+'px'})
  move(e)
  function done(p){
    window.removeEventListener('pointermove',move)
    window.removeEventListener('pointerup',done)
    window.removeEventListener('pointercancel',done)
    ghost.hidden=true
    if(id!==activeId||p.type==='pointercancel')return
    const scale=Math.min(1,440/canvas.width,400/canvas.height)/cam.z
    const [x,y]=point(p.clientX,p.clientY)
    const item={x,y,scale,w:canvas.width,h:canvas.height,image:canvas.toDataURL(),id:uid()}
    choose('select');selected.add(item.id);replace([...state.items,item])
  }
  window.addEventListener('pointermove',move)
  window.addEventListener('pointerup',done)
  window.addEventListener('pointercancel',done)
}
function transport(v,fail){
  const {file:f,root,bar}=v,video=f.kind==='video'
  const player=v.player=node(f.kind,root)
  player.crossOrigin='anonymous'
  player.preload='metadata'
  player.onerror=fail
  player.src=sourceOf(f)
  const play=button(bar,'▶',()=>player.paused?player.play().catch(()=>toast('Cannot play this format')):player.pause(),'Play / pause')
  function playIcon(){
    play.replaceChildren()
    icon(play,player.paused?'play':'pause')
  }
  playIcon()
  let frame
  function tick(){
    if(v.dead||player.paused)return
    if(loop&&!drag&&player.currentTime>=loop[1])player.currentTime=loop[0]
    paint()
    frame=requestAnimationFrame(tick)
  }
  player.onplay=()=>{playIcon();cancelAnimationFrame(frame);tick()}
  player.onpause=()=>{playIcon();cancelAnimationFrame(frame)}
  const timeline=node('canvas',video?bar:root,'timeline')
  timeline.width=800;timeline.height=76
  timeline.title='Seek · Shift-drag to loop · double-click to clear'
  const time=node('small',bar,'','0:00')
  const ctx=timeline.getContext('2d')
  let peaks,loop,drag
  function paint(){
    const t=player.currentTime,d=Number.isFinite(player.duration)?player.duration:Infinity
    time.textContent=clockTime(t)+' / '+(Number.isFinite(d)?clockTime(d):'—')
    ctx.clearRect(0,0,800,76)
    if(loop){
      ctx.fillStyle='#b594ff55'
      ctx.fillRect(loop[0]/d*800,0,(loop[1]-loop[0])/d*800,76)
    }
    for(let i=0;i<200;i++){
      ctx.fillStyle=i/200<t/d?'#d4caff':'#7579a0'
      const h=peaks?Math.max(3,peaks[i]*72):6
      ctx.fillRect(i*4,38-h/2,peaks?2.8:4,h)
    }
    ctx.fillStyle='white';ctx.fillRect(t/d*800,0,3,76)
  }
  if(!video){
    node('div',root,'trackName',f.name)
    waveform(sourceOf(f)).then(p=>{peaks=p;paint()}).catch(()=>{timeline.title='Seek · waveform unavailable'})
  }
  player.ontimeupdate=paint
  player.onended=()=>{if(loop){player.currentTime=loop[0];player.play().catch(()=>{})}}
  player.ondurationchange=paint
  player.onloadedmetadata=()=>{
    if(player.duration===Infinity){
      player.addEventListener('seeked',()=>{player.currentTime=0},{once:true})
      player.currentTime=1e10
    }
  }
  const seek=e=>clamp(e.offsetX/timeline.clientWidth,0,1)*player.duration
  timeline.onpointerdown=e=>{
    if(!Number.isFinite(player.duration))return
    timeline.setPointerCapture(e.pointerId)
    drag={start:seek(e),loop:e.shiftKey};loop=null;player.currentTime=drag.start;paint()
  }
  timeline.onpointermove=e=>{
    if(!drag)return
    if(drag.loop)loop=[drag.start,seek(e)].sort((a,b)=>a-b)
    else player.currentTime=seek(e)
    paint()
  }
  timeline.onlostpointercapture=()=>{
    drag=null
    if(loop&&loop[1]-loop[0]<.08)loop=null
    if(loop)player.currentTime=loop[0]
    paint()
  }
  timeline.ondblclick=()=>{loop=null;paint()}
  const cue=button(bar,'',()=>{
    player.pause()
    const i=lookup(v.id),time=player.currentTime
    const note={id:uid(),x:i.x+(i.w+14)*i.scale,y:i.y+28*state.items.filter(n=>n.cue?.id===i.id).length/cam.z,
      text:'▶ '+clockTime(time)+'  ',cue:{id:i.id,time},color:state.color,scale:textScale()}
    replace([...state.items,note])
    startText(0,0,note)
    editor.setSelectionRange(note.text.length,note.text.length)
  },'Note at current time')
  icon(cue,'bookmark-plus')
  if(!video){paint();return}
  const capture=button(bar,'',()=>{},'Drag current frame onto canvas')
  icon(capture,'camera')
  capture.onpointerdown=e=>{
    if(!player.videoWidth)return
    player.pause()
    const canvas=document.createElement('canvas')
    canvas.width=player.videoWidth;canvas.height=player.videoHeight
    canvas.getContext('2d').drawImage(player,0,0)
    pull(e,canvas)
  }
  paint()
}
async function waveform(src){
  const res=await fetch(src)
  if(+res.headers.get('content-length')>64000000){res.body.cancel();throw Error('Large file')}
  const context=new OfflineAudioContext(1,1,8000)
  const samples=(await context.decodeAudioData(await res.arrayBuffer())).getChannelData(0)
  const peaks=new Float32Array(200)
  for(let i=0;i<samples.length;i++){
    const j=Math.floor(i*200/samples.length)
    peaks[j]=Math.max(peaks[j],Math.abs(samples[i]))
  }
  const max=Math.max(.001,...peaks)
  return peaks.map(x=>x/max)
}
let recording
async function startRecording(){
  if(recording)return
  const session=recording={id:activeId,x:mouseX,y:mouseY}
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(recording!==session){stream.getTracks().forEach(t=>t.stop());return}
    session.stream=stream
    const rec=session.rec=new MediaRecorder(stream)
    const chunks=[]
    rec.ondataavailable=e=>chunks.push(e.data)
    rec.onstop=()=>{
      const reader=new FileReader()
      reader.onload=()=>placeFile({name:'Voice note',type:'audio/webm',kind:'audio',data:reader.result},session.x,session.y,session.id)
      reader.readAsDataURL(new Blob(chunks,{type:'audio/webm'}))
    }
    rec.start()
    $('recording').hidden=false
  }catch{endRecording();toast('Microphone unavailable')}
}
function endRecording(){
  if(recording?.rec?.state==='recording')recording.rec.stop()
  recording?.stream?.getTracks().forEach(t=>t.stop())
  recording=null
  $('recording').hidden=true
}
function initMedia(){
  $('files').onclick=()=>{closePanels();$('explorer').showModal();browse($('folder').value||undefined)}
  $('closeFiles').onclick=()=>$('explorer').close()
  $('folder').onkeydown=e=>{if(e.key==='Enter')browse(e.target.value)}
  window.addEventListener('dragover',e=>e.preventDefault())
  window.addEventListener('drop',e=>{
    e.preventDefault()
    if(gesture||document.querySelector('dialog[open]'))return
    importFiles(Array.from(e.dataTransfer.files,f=>window.book.dropped(f)),e.clientX,e.clientY)
  })
  window.addEventListener('keyup',e=>{if(e.key.toLowerCase()==='r')endRecording()})
  window.addEventListener('blur',endRecording)
}
