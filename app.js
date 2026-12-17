'use strict'
const $ = id => document.getElementById(id)
const stage = $('stage'), world = $('world'), editor = $('editor')
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
const uid = () => crypto.randomUUID()
const loaded=window.book.library('init')
let activeId=loaded.id
let state=loaded.sketch || {
  items: [], name:'Untitled sketch', color:'#ffffff', width:4, smooth:65,
  camera:{x:0,y:0,z:1}
}
delete loaded.sketch
let cam = state.camera
state.screenText ??= true
const textScale=()=>state.screenText?1/cam.z:1
const origin={x:cam.x,y:cam.y}
const itemTransform=(i,base=origin)=>'translate('+(i.x-base.x)+' '+(i.y-base.y)+') rotate('+(i.angle||0)+') scale('+(i.scale||1)+')'
state.screenWidth ??= true
const brushWidth = () => state.width / (state.screenWidth ? cam.z : 1)
// Track depth in screen space so panning still moves the stars at extreme zoom.
const depths = [.065,.18,.34]
let layers = state.sky ??= depths.map(()=>({x:0,y:0}))
const skyScale = (depth,z=cam.z) => z ** (depth*.36)
let saveTimer, pending=false
function save(){
  clearTimeout(saveTimer)
  if(loaded.error) return false
  if(!pending) return true
  const result=window.book.library('save',activeId,state)
  pending=result!==true
  $('warning').hidden=!pending
  return !pending
}
function dirty() {
  pending=true
  clearTimeout(saveTimer)
  saveTimer = setTimeout(()=>gesture?dirty():save(), 350)
}
$('warning').hidden = !loaded?.error
window.onbeforeunload = () => { finishText(); save() }

function sky() {
  const canvas=$('stars'), dpr=devicePixelRatio
  const w=Math.round(innerWidth*dpr), h=Math.round(innerHeight*dpr)
  if(canvas.width!==w || canvas.height!==h) {
    canvas.width=w
    canvas.height=h
  }
  const ctx=canvas.getContext('2d')
  ctx.setTransform(dpr,0,0,dpr,0,0)
  ctx.clearRect(0,0,innerWidth,innerHeight)
  ctx.fillStyle='#e3e8ff'
  // Regenerate just the visible tiles from their signed coordinates.
  layers.forEach(({x,y},i)=>{
    const scale=skyScale(depths[i]), tile=256*scale
    const left=(x*scale-innerWidth/2)/tile, top=(y*scale-innerHeight/2)/tile
    for(let row=Math.floor(top-2/tile);row<=top+(innerHeight+2)/tile;row++){
      for(let col=Math.floor(left-2/tile);col<=left+(innerWidth+2)/tile;col++){
        let seed=Math.imul(row,73856093)^Math.imul(col,19349663)^Math.imul(i+1,83492791)
        const random=()=>{
          seed=(Math.imul(seed,1664525)+1013904223)>>>0
          return seed/4294967296
        }
        for(let n=0;n<12-i*3;n++){
          const sx=(col-left+random())*tile, sy=(row-top+random())*tile
          const radius=(.42+i*.18+random()**3*.55)*Math.sqrt(scale)
          ctx.globalAlpha=.18+i*.06+random()*.48
          ctx.beginPath()
          ctx.arc(sx,sy,radius,0,Math.PI*2)
          ctx.fill()
        }
      }
    }
  })
}

const past=[], future=[]
let selected = new Set(), tool='pen', gesture, writing, space=false, lastTap
function record(previous) {
  past.push(previous)
  if (past.length>120) past.shift()
  future.length=0
  dirty()
  controls()
}
function replace(items) {
  const old=state.items
  state.items=items
  record(old)
  render()
}
function travel(from,to) {
  if (!from.length || gesture) return
  lastTap=null
  selected.clear()
  to.push(state.items)
  state.items=from.pop()
  render()
  dirty()
}
const undo=()=>travel(past,future), redo=()=>travel(future,past)
const screen = (x,y) => [(x-cam.x)*cam.z+innerWidth/2,(y-cam.y)*cam.z+innerHeight/2]
const point = (x,y) => [cam.x+(x-innerWidth/2)/cam.z,cam.y+(y-innerHeight/2)/cam.z]
const pos = e => point(e.clientX,e.clientY)
let lastZoom,skyFrame
function camera() {
  cancelAnimationFrame(skyFrame)
  skyFrame=0
  sky()
  // Keep SVG coordinates near the viewport to avoid float jitter far from home.
  if(Math.hypot(cam.x-origin.x,cam.y-origin.y)*cam.z>16384){
    origin.x=cam.x
    origin.y=cam.y
    state.items.forEach((item,i)=>world.children[i].setAttribute('transform',itemTransform(item)))
  }
  const [x,y]=screen(origin.x,origin.y)
  world.setAttribute('transform','translate('+x+' '+y+') scale('+cam.z+')')
  if(cam.z!==lastZoom){
    lastZoom=cam.z
    $('percent').textContent=Number((cam.z*100).toFixed(cam.z<.1?2:0))+'%'
    document.querySelector('[data-action=percent]').textContent=$('percent').textContent
    world.querySelectorAll('path.hit').forEach(el=>el.setAttribute('stroke-width',+el.dataset.width+12/(cam.z*el.dataset.scale)))
  }
  selectionBox()
  positionText()
}
function zoom(z,x=innerWidth/2,y=innerHeight/2) {
  if (!gesture) zoomAt(z,x,y)
}
function zoomAt(z,x,y) {
  const [a,b]=point(x,y)
  const next=clamp(z,.001,1024)
  layers.forEach((layer,i)=>{
    const delta=1/skyScale(depths[i])-1/skyScale(depths[i],next)
    layer.x+=(x-innerWidth/2)*delta
    layer.y+=(y-innerHeight/2)*delta
  })
  cam.z=next
  cam.x=a-(x-innerWidth/2)/cam.z
  cam.y=b-(y-innerHeight/2)/cam.z
  camera()
  dirty()
}
function fit() {
  if (!state.items.length) { cam.x=cam.y=0; zoom(1); return }
  const b=drawingBounds()
  cam.x=origin.x+b.x+b.width/2
  cam.y=origin.y+b.y+b.height/2
  zoom(Math.min(1024,(innerWidth-180)/b.width,(innerHeight-240)/b.height))
}
function drawingBounds(layer=world,items=state.items){
  const b=layer.getBBox()
  // SVG getBBox excludes stroke thickness, which can span many canvas units.
  const edge=items.reduce((max,i)=>i.points?Math.max(max,i.width*(i.scale||1)/2):max,0)
  return {x:b.x-edge,y:b.y-edge,width:b.width+2*edge,height:b.height+2*edge}
}
function svg(tag,attrs,parent) {
  const el=document.createElementNS(stage.namespaceURI,tag)
  for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value)
  parent.append(el)
  return el
}

// Keep raw samples in world coordinates. Symmetric filtering preserves the live tip.
function curve(points,smooth) {
  let p=points
  const strength=smooth/100
  for(let pass=0;pass<4*strength;pass++){
    const weight=Math.min(1,4*strength-pass)*.28
    p=p.map(([x,y],i)=> !i || i===p.length-1 ? [x,y] : [
      x+weight*(p[i-1][0]+p[i+1][0]-2*x),
      y+weight*(p[i-1][1]+p[i+1][1]-2*y)
    ])
  }
  const pair=([x,y])=>x+' '+y
  let d='M'+pair(p[0])
  if (!smooth) return d+p.slice(1).map(a=>'L'+pair(a)).join('')+'l0 0'
  for(let i=1;i<p.length-1;i++){
    const [x,y]=p[i], [u,v]=p[i+1]
    d+='Q'+x+' '+y+' '+(x+u)/2+' '+(y+v)/2
  }
  return d+'L'+pair(p.at(-1))
}
function draw(item,parent=world,base=origin) {
  const g=svg('g',{'data-id':item.id,transform:itemTransform(item,base)},parent)
  if(item.file){ drawFile(g,item,parent===world) } else if(item.image){
    svg('image',{href:item.image,width:item.w,height:item.h},g)
  } else if(item.text!==undefined) {
    drawText(g,item)
  } else {
    const attrs={d:curve(item.points,item.smooth),fill:'none','stroke-linecap':'round','stroke-linejoin':'round'}
    svg('path',{...attrs,stroke:item.color,'stroke-width':item.width},g)
    if(parent===world) svg('path',{...attrs,class:'hit',stroke:'transparent','data-width':item.width,'data-scale':item.scale||1,'stroke-width':item.width+12/(cam.z*(item.scale||1))},g)
  }
  return g
}
function render() {
  releaseFiles()
  world.replaceChildren()
  state.items.forEach(item=>draw(item))
  selectionBox()
  controls()
}
function box(x,y,w,h) {
  const el=$('bounds')
  el.removeAttribute('hidden')
  for(const [k,v] of Object.entries({x,y,width:w,height:h})) el.setAttribute(k,v)
}
function selectionBox() {
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
  for(const el of world.children) if(selected.has(el.dataset.id)){
    const a=el.getBoundingClientRect()
    l=Math.min(l,a.left); r=Math.max(r,a.right)
    t=Math.min(t,a.top); b=Math.max(b,a.bottom)
  }
  const handles=$('handles')
  handles.hidden=!isFinite(l)||!!gesture?.marquee
  if(!isFinite(l)) { $('bounds').setAttribute('hidden',''); return }
  box(l-8,t-8,r-l+16,b-t+16)
  Object.assign(handles.style,{left:l-8+'px',top:t-8+'px',width:r-l+16+'px',height:b-t+16+'px'})
  const item=singleText()
  $('columns').hidden=$('rows').hidden=!item
  $('delCol').disabled=!(item?.cells?.[0].length>1)
  $('delRow').disabled=!(item?.cells?.length>1)
}
function members(id) {
  const item=state.items.find(i=>i.id===id)
  return item?.group ? state.items.filter(i=>i.group===item.group).map(i=>i.id) : [id]
}
function changeSelected(fn) {
  if(selected.size) replace(state.items.map(i=>selected.has(i.id)?fn(i):i))
}
function group(split) {
  const id=split?null:uid()
  if(selected.size>1) changeSelected(i=>({...i,group:id}))
}
function removeSelected() {
  if(!selected.size) return
  const items=state.items.filter(i=>!selected.has(i.id))
  selected.clear()
  replace(items)
}

const measure=document.createElement('canvas').getContext('2d')
const singleText=()=>selected.size===1 && state.items.find(i=>selected.has(i.id)&&i.text!==undefined)
const cellsOf=item=>item.cells||[[item.text]]
function layout(item){
  const cells=cellsOf(item), pad=item.cells?10:0
  measure.font='36px Caveat'
  const widths=Array(cells[0].length).fill(item.cells?112:20)
  const heights=cells.map(row=>{
    let lines=1
    row.forEach((value,c)=>{
      const parts=value.split('\n')
      lines=Math.max(lines,parts.length)
      for(const line of parts) widths[c]=Math.max(widths[c],Math.ceil(measure.measureText(line).width)+pad*2+4)
    })
    return lines*46+pad*2
  })
  function offsets(sizes){
    let pos=-pad
    return sizes.map(size=>{const start=pos;pos+=size;return start})
  }
  const xs=offsets(widths),ys=offsets(heights)
  return (r,c)=>({x:xs[c],y:ys[r],width:widths[c],height:heights[r],pad})
}
function drawText(g,item){
  const rect=layout(item)
  cellsOf(item).forEach((row,r)=>row.forEach((value,c)=>{
    const {x,y,width,height,pad}=rect(r,c)
    const cell=svg('g',{'data-row':r,'data-col':c},g)
    svg('rect',{x,y,width,height,fill:'transparent',stroke:item.cells&&showGrid()?item.color:'none','stroke-opacity':.38},cell)
    const text=svg('text',{'font-family':'Caveat, cursive','font-size':36,fill:item.color,style:'white-space:pre;pointer-events:none'},cell)
    paintLines(text,value,item.marks?.[r]?.[c],x+pad,y+pad,cell)
  }))
}
function changeTable(rows,delta){
  const item=singleText()
  if(!item) return
  const cells=cellsOf(item).map(row=>row.slice())
  if(rows){
    if(delta>0) cells.push(Array(cells[0].length).fill(''))
    else if(cells.length>1) cells.pop()
  } else {
    for(const row of cells){
      if(delta>0) row.push('')
      else if(row.length>1) row.pop()
    }
  }
  changeSelected(i=>pack(i,cells.map((row,r)=>row.map((v,c)=>[v,i.marks?.[r]?.[c]||""]))))
}
$('addCol').onclick=()=>changeTable(false,1)
$('delCol').onclick=()=>changeTable(false,-1)
$('addRow').onclick=()=>changeTable(true,1)
$('delRow').onclick=()=>changeTable(true,-1)
$('screenText').onchange=e=>{state.screenText=e.target.checked;dirty()}

function startText(x,y,item,r=0,c=0) {
  selected.clear()
  selectionBox()
  const note=item || {id:uid(),x,y,color:state.color,text:'',scale:textScale()}
  writing={note,r,c,bits:note.marks?.[r]?.[c]||'',before:cellsOf(note)[r][c]}
  const el=world.querySelector('[data-id="'+note.id+'"] [data-row="'+r+'"][data-col="'+c+'"] text')
  if(el) for(const child of [...el.parentNode.children].slice(1))child.style.visibility='hidden'
  editor.hidden=false
  editor.value=cellsOf(note)[r][c]
  editor.style.color=note.color
  positionText()
  editor.focus()
}
function positionText() {
  if(!writing) return
  const {note,r,c}=writing
  const [x,y]=screen(note.x,note.y)
  const rect=layout(note)(r,c)
  const matrix=new DOMMatrix().rotate(note.angle||0).scale(cam.z*(note.scale||1)).translate(rect.x+rect.pad,rect.y+rect.pad)
  Object.assign(editor.style,{left:x+'px',top:y+'px',transform:matrix.toString(),width:'20px',height:'46px'})
  editor.style.width=Math.max(note.cells?rect.width-20:150,editor.scrollWidth+15)+'px'
  editor.style.height=editor.scrollHeight+'px'
  refreshFormat()
}
function finishText(cancel=false) {
  if(!writing) return
  const {note,r,c,bits}=writing
  writing=null
  refreshFormat()
  editor.hidden=true
  const text=editor.value.trimEnd()
  const items=state.items.slice(), idx=items.findIndex(i=>i.id===note.id)
  if(cancel) return render()
  if(idx>=0||text) selected=new Set(members(note.id))
  const mark=bits.slice(0,text.length).replace(/0+$/,'')
  if(text===cellsOf(note)[r][c]&&mark===(note.marks?.[r]?.[c]||'')) return render()
  const marks=cellsOf(note).map((row,y)=>row.map((_,x)=>y===r&&x===c?mark:note.marks?.[y]?.[x]||''))
  if(note.cells){
    const cells=note.cells.map(row=>row.slice())
    cells[r][c]=text
    items[idx]={...note,cells,marks,text:cells[0][0]}
  } else if(text) items[idx<0?items.length:idx]={...note,text,marks}
  else {items.splice(idx,1);selected.clear()}
  replace(items)
}
editor.oninput=updateMarks
editor.onblur=()=>finishText()
editor.onkeydown=e=>{
  if(formatKey(e)) return
  if(e.key==='Tab'&&writing.note.cells){
    e.preventDefault()
    const {note,r,c}=writing, cols=note.cells[0].length, count=cols*note.cells.length
    const next=(r*cols+c+(e.shiftKey?-1:1)+count)%count
    finishText()
    startText(0,0,state.items.find(i=>i.id===note.id),Math.floor(next/cols),next%cols)
  } else if(e.key==='Escape'||(e.key==='Enter'&&(e.ctrlKey||e.metaKey))){
    e.preventDefault()
    finishText(e.key==='Escape')
  }
  e.stopPropagation()
}

function beginTransform(e){
  if(gesture||e.button!==0) return
  e.preventDefault()
  closePanels()
  lastTap=null
  const b=$('handles').getBoundingClientRect()
  const rotate=e.currentTarget.id==='rotate'
  const px=rotate?b.left+b.width/2:e.clientX<b.left+b.width/2?b.right-8:b.left+8
  const py=rotate?b.top+b.height/2:e.clientY<b.top+b.height/2?b.bottom-8:b.top+8
  const [a,b0]=point(px,py)
  gesture={active:'transform',rotate,px,py,a,b:b0,x:e.clientX,y:e.clientY,ptr:e.pointerId,initial:state.items}
  stage.setPointerCapture(e.pointerId)
}
document.querySelectorAll('.corner,#rotate').forEach(button=>button.onpointerdown=beginTransform)
function transformSelection(g,e){
  const dx=g.x-g.px,dy=g.y-g.py
  const x=e.clientX-g.px,y=e.clientY-g.py
  let angle=0, factor=1
  if(g.rotate){
    angle=Math.atan2(y,x)-Math.atan2(dy,dx)
    if(e.shiftKey) angle=Math.round(angle*12/Math.PI)*Math.PI/12
  } else {
    factor=clamp((x*dx+y*dy)/(dx*dx+dy*dy),.01,100)
  }
  const sin=Math.sin(angle)*factor,cos=Math.cos(angle)*factor
  state.items=g.initial.map((i,j)=>{
    if(!selected.has(i.id)) return i
    const u=i.x-g.a,v=i.y-g.b
    const item={...i,x:g.a+u*cos-v*sin,y:g.b+u*sin+v*cos,
      scale:(i.scale||1)*factor,angle:((i.angle||0)+angle*180/Math.PI)%360}
    const el=world.children[j]
    el.setAttribute('transform',itemTransform(item))
    const hit=el.querySelector('path.hit')
    if(hit){
      hit.dataset.scale=item.scale
      hit.setAttribute('stroke-width',i.width+12/(cam.z*item.scale))
    }
    return item
  })
  selectionBox()
}

let toastTimer
function toast(message){
  clearTimeout(toastTimer)
  $('toast').textContent=message
  $('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,2200)
}
async function pasteImage(source,sketchId){
  if(!source) return toast('Copy a screenshot first')
  const img=new Image()
  img.src=source
  try { await img.decode() } catch { return toast('Could not read the image') }
  if(activeId!==sketchId||gesture||$('library').open) return
  finishText()
  const w=img.naturalWidth,h=img.naturalHeight
  const scale=Math.min(1,innerWidth*.7/w,innerHeight*.65/h)/cam.z
  const item={id:uid(),image:source,w,h,scale,x:cam.x-w*scale/2,y:cam.y-h*scale/2}
  choose('select')
  selected.add(item.id)
  replace([...state.items,item])
}
$('fullscreen').onclick=()=>{closePanels();window.book.fullscreen()}
window.book.onFullscreen(value=>{
  document.body.classList.toggle('fullscreen',value)
  $('fullscreen').querySelector('span').textContent=value?'Exit full screen':'Full screen'
})
window.addEventListener('keydown',e=>{
  if(e.key==='F11'){
    e.preventDefault()
    if(!e.repeat) $('fullscreen').click()
  }
},true)

const targetId=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-id]')?.dataset.id
function erase(x,y) {
  const id=targetId(x,y)
  if(!id) return
  const item=state.items.find(i=>i.id===id)
  if(!item?.points) return
  state.items=state.items.filter(i=>i.id!==id)
  world.querySelector('[data-id="'+id+'"]').remove()
}
stage.onpointerdown=e=>{
  if(gesture || e.button===2) return
  if(writing) { finishText(); return }
  if(closePanels()) return
  const {clientX:x,clientY:y}=e
  if(e.target.closest('.mediaBar,.timeline,.interact')||interact(e)) return
  if(e.button===0&&(e.ctrlKey||e.metaKey)){
    e.preventDefault()
    lastTap=null
    stage.setPointerCapture(e.pointerId)
    gesture={active:'zoom',x,y,start:cam.z,initial:state.items,ptr:e.pointerId}
    stage.style.cursor='zoom-in'
    return
  }
  const active=space||e.button===1?'hand':tool
  const [a,b]=pos(e)
  const id=targetId(x,y)
  const tap=lastTap
  lastTap=null
  if(!e.altKey&&active!=='hand' && active!=='erase' && (active==='text'||(tap && performance.now()-tap.time<420 && Math.hypot(x-tap.x,y-tap.y)<6))){
    if(tap?.dot && state.items.at(-1)?.id===tap.dot){
      state.items=past.pop()
      render()
      dirty()
    }
    const hit=targetId(x,y)
    const cell=document.elementFromPoint(x,y)?.closest('[data-row]')?.dataset
    startText(a,b-23*textScale(),state.items.find(i=>i.id===hit && i.text!==undefined),Number(cell?.row||0),Number(cell?.col||0))
    e.preventDefault()
    return
  }
  stage.setPointerCapture(e.pointerId)
  const g=gesture={active,x,y,a,b,initial:state.items,ptr:e.pointerId}
  if(active==='hand'){
    g.cx=cam.x;g.cy=cam.y
    g.sky=layers.map(layer=>({...layer}))
    stage.style.cursor='grabbing'
  } else if(active==='pen'){
    selected.clear()
    selectionBox()
    g.item={id:uid(),points:[[0,0]],x:a,y:b,width:brushWidth(),color:state.color,smooth:state.smooth}
    g.el=draw(g.item)
  } else if(active==='erase'){
    erase(x,y)
    g.last=[x,y]
  } else if(id){
    if(!e.shiftKey && !selected.has(id)) selected.clear()
    const toggle=e.shiftKey&&selected.has(id)
    members(id).forEach(key=>toggle?selected.delete(key):selected.add(key))
    selectionBox()
    controls()
    g.move=!toggle
    if(g.move&&selected.size===1) beginCell(g,e,id)
  } else {
    if(!e.shiftKey) selected.clear()
    g.marquee=true
    selectionBox()
  }
}
function inkSample(g,e,final) {
  const [a,b]=pos(e), x=a-g.a,y=b-g.b
  const p=g.item.points,[u,v]=p.at(-1)
  if(Math.hypot(u-x,v-y)*cam.z>(final?0:1.6)) p.push([x,y])
}
// Translate a padded viewport on the compositor. Repaint vectors only when
// crossing the margin or finishing the drag, keeping buffers screen-sized.
const margin=320
function endPan(g){
  if(g.buffer){
    stage.removeAttribute('viewBox')
    for(const key of ['left','top','width','height','transform','willChange']) stage.style[key]=''
    $('handles').style.transform=''
    g.buffer=null
  }
  camera()
}
function pan(g,dx,dy){
  if(!skyFrame) skyFrame=requestAnimationFrame(()=>{skyFrame=0;sky()})
  if(!state.items.length) return
  if(!g.buffer){
    const w=innerWidth+2*margin,h=innerHeight+2*margin
    Object.assign(stage.style,{left:-margin+'px',top:-margin+'px',width:w+'px',height:h+'px',willChange:'transform'})
    stage.setAttribute('viewBox',[-margin,-margin,w,h].join(' '))
    g.buffer={x:0,y:0}
  }
  let x=dx-g.buffer.x,y=dy-g.buffer.y
  if(Math.max(Math.abs(x),Math.abs(y))>=margin){
    g.buffer={x:dx,y:dy}
    x=y=0
    stage.style.transform=$('handles').style.transform=''
    camera()
  }
  const shift='translate3d('+x+'px,'+y+'px,0)'
  stage.style.transform=shift
  if(selected.size) $('handles').style.transform=shift
}
function updateGesture(e,final=false) {
  const g=gesture
  if(!g||g.ptr!==e.pointerId) return
  const x=e.clientX,y=e.clientY, dx=x-g.x,dy=y-g.y
  if(Math.hypot(dx,dy)>3) g.moved=true
  if(g.cell&&g.moved) return dragCell(g,e,final)
  if(g.active==='zoom'){
    // One octave per 100 CSS pixels. Sample the latest pen position once per frame.
    g.target=g.start*2**(-dy/100)
    const apply=()=>{
      g.frame=0
      if(gesture!==g) return
      stage.style.cursor=g.target<cam.z?'zoom-out':'zoom-in'
      zoomAt(g.target,g.x,g.y)
    }
    if(final){cancelAnimationFrame(g.frame);apply()}
    else if(!g.frame) g.frame=requestAnimationFrame(apply)
  } else if(g.active==='transform'){
    if(g.moved) transformSelection(g,e)
  } else if(g.active==='pen'){
    for(const sample of e.getCoalescedEvents?.()||[]) inkSample(g,sample,false)
    inkSample(g,e,final)
    g.el.firstChild.setAttribute('d',curve(g.item.points,g.item.smooth))
  } else if(g.active==='hand'){
    cam.x=g.cx-dx/cam.z; cam.y=g.cy-dy/cam.z
    layers.forEach((layer,i)=>{
      const speed=depths[i]/skyScale(depths[i])
      layer.x=g.sky[i].x-dx*speed
      layer.y=g.sky[i].y-dy*speed
    })
    if(final) endPan(g)
    else pan(g,dx,dy)
  } else if(g.active==='erase'){
    const [u,v]=g.last
    const n=Math.max(1,Math.ceil(Math.hypot(x-u,y-v)/5))
    for(let i=1;i<=n;i++) erase(u+(x-u)*i/n,v+(y-v)*i/n)
    g.last=[x,y]
  } else if(g.marquee){
    box(Math.min(x,g.x),Math.min(y,g.y),Math.abs(dx),Math.abs(dy))
    if(final && g.moved){
      for(const el of world.children) {
        const r=el.getBoundingClientRect()
        if(r.right>=Math.min(x,g.x)&&r.left<=Math.max(x,g.x)&&r.top<=Math.max(y,g.y)&&r.bottom>=Math.min(y,g.y))
          members(el.dataset.id).forEach(k=>selected.add(k))
      }
    }
  } else if(g.move&&g.moved){
    state.items=g.initial.map(i=>selected.has(i.id)?{...i,x:i.x+dx/cam.z,y:i.y+dy/cam.z}:i)
    state.items.forEach((i,j)=>{
      if(selected.has(i.id)) world.children[j].setAttribute('transform',itemTransform(i))
    })
    selectionBox()
  }
}
stage.onpointermove=e=>updateGesture(e)
stage.onpointerup=e=>{
  const g=gesture
  if(!g||e.pointerId!==g.ptr) return
  updateGesture(e,true)
  gesture=null
  if(g.active==='pen'){
    g.el.lastChild.setAttribute('d',g.el.firstChild.getAttribute('d'))
    state.items=[...state.items,g.item]
  }
  if(!g.moved && ['pen','select'].includes(g.active))
    lastTap={x:g.x,y:g.y,time:performance.now(),dot:g.item?.id}
  if(state.items!==g.initial) record(g.initial)
  selectionBox()
  controls()
  dirty()
}
stage.onlostpointercapture=()=>{
  clearDrop()
  if(!gesture) return
  if(gesture.active==='hand') endPan(gesture)
  state.items=gesture.initial
  gesture=null
  render()
}
stage.onwheel=e=>{
  if(e.target.closest('.interact'))return
  e.preventDefault()
  zoom(cam.z*Math.exp(-clamp(e.deltaY,-200,200)*.002),e.clientX,e.clientY)
}
editor.onwheel=stage.onwheel
stage.oncontextmenu=e=>{
  e.preventDefault()
  if(!gesture) {
    center.textContent='More'
    popup('radial',e.clientX-132,e.clientY-132)
  }
}
editor.oncontextmenu=stage.oncontextmenu

function icon(el,name) {
  const i=el.tagName==='I'?el:document.createElement('i')
  i.style.setProperty('--icon','url("node_modules/lucide-static/icons/'+name+'.svg")')
  if(i!==el) el.prepend(i)
}
document.querySelectorAll('[data-icon]').forEach(el=>icon(el,el.dataset.icon))
const tools=[...document.querySelectorAll('[data-tool]')]
function controls(){
  $('undo').disabled=!past.length
  $('redo').disabled=!future.length
  for(const id of ['undo','redo']) {
    const copy=document.querySelector('#radial [data-action="'+id+'"]')
    if(copy) copy.disabled=$(id).disabled
  }
  $('name').textContent=state.name
  document.body.style.setProperty('--ink',state.color)
  $('sample').style.height=Math.min(state.width,16)+'px'
  document.querySelectorAll('[data-tool]').forEach(b=>{
    b.classList.toggle('active',b.dataset.tool===tool)
    b.setAttribute('aria-pressed',b.dataset.tool===tool)
  })
  stage.style.cursor=space?'grab':{select:'default',pen:'crosshair',text:'text',erase:'cell',hand:'grab'}[tool]
}
function choose(next){
  closePanels()
  tool=next
  lastTap=null
  selected.clear()
  selectionBox()
  controls()
}
tools.forEach(b=>b.onclick=()=>choose(b.dataset.tool))
function closePanels(){
  const open=document.querySelector('.panel:not([hidden])')
  if(open) open.hidden=true
  return !!open
}
function popup(id,x,y){
  const el=$(id),wasOpen=!el.hidden
  closePanels()
  lastTap=null
  if(wasOpen) return
  el.hidden=false
  if(x!=null) {
    el.style.left=clamp(x,10,innerWidth-el.offsetWidth-10)+'px'
    el.style.top=clamp(y??innerHeight-105-el.offsetHeight,50,innerHeight-el.offsetHeight-10)+'px'
  }
}
$('menu').onclick=(e,x=20,y=74)=>{
  $('rename').value=state.name
  $('group').disabled=selected.size<2
  $('ungroup').disabled=!state.items.some(i=>selected.has(i.id)&&i.group)
  $('copy').disabled=!selected.size
  $('remove').disabled=!selected.size
  $('focusMode').querySelector('span').textContent=document.body.classList.contains('quiet')?'Show controls':'Hide controls'
  popup('options',x,y)
}
function selectAll(){
  choose('select')
  selected=new Set(state.items.map(i=>i.id))
  selectionBox()
}
$('all').onclick=selectAll
$('group').onclick=()=>{group(false);closePanels()}
$('ungroup').onclick=()=>{group(true);closePanels()}
$('remove').onclick=()=>{removeSelected();closePanels()}
$('viewTools').querySelectorAll('button').forEach(b=>b.onclick=()=>$(b.dataset.action).click())
$('rename').oninput=e=>{
  state.name=e.target.value.trim()||'Untitled sketch'
  controls()
  dirty()
}
$('rename').onkeydown=e=>{if(['Enter','Escape'].includes(e.key)) closePanels()}
$('about').onclick=()=>popup('licenses')
$('closeLicenses').onclick=()=>closePanels()
$('hint').onclick=$('help').onclick=()=>popup('guide')
$('focusMode').onclick=()=>{closePanels(); document.body.classList.toggle('quiet')}
$('undo').onclick=undo
$('redo').onclick=redo
$('plus').onclick=()=>zoom(cam.z*1.25)
$('minus').onclick=()=>zoom(cam.z/1.25)
$('percent').onclick=()=>zoom(1)
$('fit').onclick=fit

function setColor(color) {
  state.color=color
  changeSelected(i=>({...i,color}))
  controls()
  dirty()
  closePanels()
}
for(const color of ['#ffffff','#c1b6ff','#82c4ff','#74e4d7','#9ceda4','#ffdc82','#ffad76','#ff879e','#f39aed','#15172e']){
  const button=document.createElement('button')
  button.title=color
  button.style.backgroundColor=color
  button.onclick=()=>setColor(color)
  $('colors').append(button)
}
$('custom').onchange=e=>setColor(e.target.value)
$('color').onclick=(e,x=innerWidth/2+12,y)=>{
  $('custom').value=state.color
  for(const b of $('colors').children) b.classList.toggle('chosen',b.title===state.color)
  popup('palette',x,y)
}
function sliders(){
  $('widthValue').value=state.width+' px'
  $('smoothValue').value=state.smooth+'%'
  controls()
  dirty()
}
for(const key of ['width','smooth']){
  $(key).oninput=e=>{state[key]=+e.target.value; sliders()}
  $(key).onchange=()=>changeSelected(i=>i.points?{...i,[key]:key==='width'?brushWidth()/(i.scale||1):state[key]}:i)
}
function widthMode(){
  $('screenWidth').checked=state.screenWidth
  $('widthHint').textContent=state.screenWidth
    ? 'New strokes look the same width at every zoom level.'
    : 'New strokes match the canvas scale and look thicker when zoomed in.'
}
$('screenWidth').onchange=e=>{
  state.screenWidth=e.target.checked
  widthMode()
  dirty()
}
$('brush').onclick=(e,x=innerWidth/2+32,y)=>{
  $('screenText').checked=state.screenText
  widthMode()
  $('width').value=state.width
  $('smooth').value=state.smooth
  sliders()
  popup('settings',x,y)
}
const center=$('more').querySelector('span')
$('more').onclick=e=>{
  const rect=$('radial').getBoundingClientRect()
  $('menu').onclick(e,rect.x,rect.y)
}
const ring=[$('color'),$('brush'),tools[2],tools[4],tools[3],tools[1],tools[0],$('fit'),$('undo'),$('redo'),$('files')]
ring.forEach((source,index)=>{
  const button=source.cloneNode(true)
  if(source.id) button.dataset.action=source.id
  button.removeAttribute('id')
  button.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'))
  const angle=index*2*Math.PI/ring.length
  button.style.left=131+Math.sin(angle)*96+'px'
  button.style.top=131-Math.cos(angle)*96+'px'
  if(source===$('brush')) {
    button.replaceChildren()
    icon(button,'sliders-horizontal')
  }
  button.onmouseenter=()=>center.textContent=source.title.split(' (')[0]
  button.onmouseleave=()=>center.textContent='More'
  button.onclick=e=>{
    const rect=$('radial').getBoundingClientRect()
    closePanels()
    source.onclick(e,rect.x,rect.y)
  }
  $('radial').append(button)
})

async function embedFont(output){
  if(output.querySelector('text')){
    const font=await fetch('node_modules/@fontsource/caveat/files/caveat-latin-500-normal.woff2')
    const bytes=new Uint8Array(await font.arrayBuffer())
    svg('style',{},output).textContent='@font-face{font-family:Caveat;src:url(data:font/woff2;base64,'+btoa(String.fromCharCode(...bytes))+')}'
  }
}

$('export').onclick=async()=>{
  closePanels()
  const output=stage.cloneNode(true)
  output.querySelectorAll('#bounds,.hit,foreignObject,.searchHit').forEach(el=>el.remove())
  output.firstElementChild.removeAttribute('transform')
  const b=drawingBounds()
  const size=Math.max(b.width,b.height)||500
  const pad=size*.05, scale=clamp(size,500,4096)/size
  output.setAttribute('viewBox',[b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad].join(' '))
  output.setAttribute('width',(b.width+2*pad)*scale)
  output.setAttribute('height',(b.height+2*pad)*scale)
  output.style.background='#151c38'
  await embedFont(output)
  await window.book.export(state.name,new XMLSerializer().serializeToString(output))
}
window.onkeydown=e=>{
  if(document.querySelector('dialog[open]')) return
  if(e.key==='Escape' && e.target.matches('input')) { closePanels(); return }
  if(e.target.matches('input,textarea,select') || gesture) return
  const key=e.key.toLowerCase(), ctrl=e.ctrlKey||e.metaKey
  if(ctrl){
    if(key==='z') e.shiftKey?redo():undo()
    else if(key==='y') redo()
    else if(key==='0') zoom(1)
    else if(key==='g') group(e.shiftKey)
    else if(key==='a') selectAll()
    else if(key==='c') { if(!e.repeat) copySelection() }
    else if(key==='v') { if(!e.repeat) pasteClipboard(e.shiftKey) }
    else return
  } else if(key==='escape'){
    if(!closePanels()) choose('pen')
  } else if(key==='tab') $('focusMode').click()
  else if(key==='delete'||key==='backspace') removeSelected()
  else if(key===' ') { space=true; controls() }
  else if(key==='f') fit()
  else if(key==='g'&&e.shiftKey) group(true)
  else {
    const next={b:'pen',v:'select',t:'text',h:'hand',e:'erase'}[key]
    if(!next) return
    choose(next)
  }
  e.preventDefault()
}
window.onkeyup=e=>{if(e.key===' '){space=false;controls()}}
window.onblur=()=>{space=false;controls()}
window.onresize=()=>{
  if(gesture?.active==='hand'){
    endPan(gesture)
    gesture=null
    controls()
    dirty()
  } else camera()
  closePanels()
}
initExtras()
render()
camera()
document.fonts.load('36px Caveat').then(()=>{if(!gesture&&!writing) render()})
