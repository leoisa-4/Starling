'use strict'
const showGrid=()=>localStorage.getItem('tableGrid')!=='off'
const atPointer=e=>document.elementFromPoint(e.clientX,e.clientY)
const lookup=id=>state.items.find(i=>i.id===id)
const localPoint=(g,e)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(g.getScreenCTM().inverse())
let mouseX=0,mouseY=0
window.addEventListener('pointermove',e=>{mouseX=e.clientX;mouseY=e.clientY})

// A nibble per UTF-16 position matches native textarea offsets, even for emoji.
function paintLines(text,value,bits='',x,y,cell){
  let offset=0
  value.split('\n').forEach((line,i)=>{
    const top=y+i*46
    let left=x
    for(let a=0,b;a<line.length||a===0;a=b){
      const mask=parseInt(bits[offset+a]||0,16)
      b=a+1
      while(b<line.length&&(bits[offset+b]||'0')===(bits[offset+a]||'0')) b++
      const part=line.slice(a,b)
      const style=(mask&1?'font-weight:bold;':'')+(mask&2?'font-style:italic;':'')+(mask&4?'text-decoration:line-through;':'')
      svg('tspan',{x:left,y:top+35,style},text).textContent=part
      measure.font=(mask&2?'italic ':'')+(mask&1?'bold ':'')+'36px Caveat'
      const width=measure.measureText(part).width
      if(mask&8){
        const bg=svg('rect',{x:left,y:top+3,width,height:41,rx:4,fill:'#ffe07a',opacity:.36,'pointer-events':'none'},cell)
        cell.insertBefore(bg,text)
      }
      left+=width
    }
    offset+=line.length+1
  })
}
function updateMarks(){
  const {before,bits}=writing, value=editor.value
  let a=0,b=0
  while(a<editor.selectionStart&&a<before.length&&before[a]===value[a]) a++
  while(b<before.length-a&&b<value.length-a&&before.at(-1-b)===value.at(-1-b)) b++
  writing.bits=bits.slice(0,a).padEnd(a,'0')+'0'.repeat(value.length-b-a)+bits.slice(before.length-b)
  writing.before=value
  positionText()
}
function refreshFormat(){
  const a=editor.selectionStart,b=editor.selectionEnd
  $('format').hidden=!writing||a===b
  if(!writing){$('markPreview')?.replaceChildren();return}
  const bits=writing.bits.padEnd(editor.value.length,'0')
  Array.from($('format').children).forEach((el,i)=>{
    el.classList.toggle('active',a!==b&&Array.from(bits.slice(a,b)).every(ch=>parseInt(ch,16)&(1<<i)))
  })
  // Keep the native textarea for caret positioning, IME, clipboard and undo.
  const preview=$('markPreview')||document.body.appendChild(document.createElement('div'))
  preview.id='markPreview'
  preview.replaceChildren()
  if(!/[1-f]/.test(bits)){editor.style.webkitTextFillColor='';editor.style.caretColor='';return}
  editor.style.webkitTextFillColor='transparent'
  editor.style.caretColor=writing.note.color
  preview.style.cssText=editor.style.cssText
  preview.style.webkitTextFillColor='currentColor'
  for(let a=0,b;a<bits.length;a=b){
    b=a+1
    while(b<bits.length&&bits[a]===bits[b])b++
    const mask=parseInt(bits[a],16),span=document.createElement('span')
    if(mask&1) span.style.fontWeight='bold'
    if(mask&2) span.style.fontStyle='italic'
    if(mask&4) span.style.textDecoration='line-through'
    if(mask&8) span.style.background='#ffe07a55'
    span.textContent=editor.value.slice(a,b)
    preview.append(span)
  }
}
function toggleMark(i){
  const a=editor.selectionStart,b=editor.selectionEnd
  if(!writing||a===b)return
  const bits=writing.bits.padEnd(editor.value.length,'0').split(''),flag=1<<i
  const clear=bits.slice(a,b).every(ch=>parseInt(ch,16)&flag)
  for(let j=a;j<b;j++){
    const n=parseInt(bits[j],16)
    bits[j]=(clear?n&~flag:n|flag).toString(16)
  }
  writing.bits=bits.join('')
  refreshFormat()
}
function formatKey(e){
  if(!(e.ctrlKey||e.metaKey))return
  const i=(e.shiftKey?['','','x','h']:['b','i']).indexOf(e.key.toLowerCase())
  if(i<0)return
  e.preventDefault()
  e.stopPropagation()
  toggleMark(i)
  return true
}
function interact(e){
  if(e.button||space)return false
  const item=lookup(targetId(e.clientX,e.clientY))
  if(item?.cue&&tool==='select'&&!e.altKey){
    const player=fileViews.get(item.cue.id)?.player
    if(player){player.currentTime=item.cue.time;player.pause()}
    else toast('Recording unavailable')
    return false
  }
  if(!(e.ctrlKey||e.metaKey)||!item)return false
  if(item.file?.token){openExternal(item.file.token,true);return true}
  const el=atPointer(e)?.closest('[data-row]')
  if(!el)return false
  const {row,col}=el.dataset
  const value=cellsOf(item)[row][col]
  const p=localPoint(el,e), rect=layout(item)(+row,+col)
  const line=value.split('\n')[Math.floor((p.y-rect.y-rect.pad)/46)]||''
  measure.font='36px Caveat'
  for(const match of line.matchAll(/https?:\/\/[^\s<>"']+|[A-Za-z]:[\\/][^"\r\n]*|\/(?:home|Users|tmp|mnt|var|opt)\/[^\r\n"]+/gi)){
    const x=p.x-rect.x-rect.pad
    if(x>=measure.measureText(line.slice(0,match.index)).width-3&&x<=measure.measureText(line.slice(0,match.index+match[0].length)).width+4){
      openExternal(match[0].trim().replace(/[.,;!]$/,''))
      return true
    }
  }
  return false
}
function pack(item,grid){
  const cells=grid.map(row=>row.map(a=>a[0]))
  return {...item,text:cells[0][0],cells:cells.length*cells[0].length>1?cells:undefined,marks:grid.map(row=>row.map(a=>a[1]))}
}
function unpack(item){
  return cellsOf(item).map((row,r)=>row.map((v,c)=>[v,item.marks?.[r]?.[c]||'']))
}
function cellAt(e){
  const el=atPointer(e)?.closest('[data-row]')
  if(!el)return
  const item=lookup(el.parentNode.dataset.id),r=+el.dataset.row,c=+el.dataset.col
  const rect=layout(item)(r,c),p=localPoint(el,e)
  const u=(p.x-rect.x)/rect.width,v=(p.y-rect.y)/rect.height
  return {item,r,c,rect,u,v,el}
}
function beginCell(g,e,id){
  if(!e.altKey||lookup(id)?.text===undefined)return
  const src=cellAt(e)
  if(!src)return
  const {item,r,c,u,v}=src
  const axis=item.cells&&(c===0&&u<.17?'row':r===0&&v<.2?'col':null)
  g.cell={item,r,c,axis}
}
function clearDrop(){
  $('ghost').hidden=true
  $('dropLine')?.remove()
}
function dragCell(g,e,final){
  clearDrop()
  const {item,r,c,axis}=g.cell, hit=cellAt(e)
  const src=unpack(item),payload=src[r][c]
  if(!hit){
    if(axis||!payload[0])return
    if(!final){
      $('ghost').hidden=false
      $('ghost').textContent=payload[0]
      Object.assign($('ghost').style,{left:e.clientX+10+'px',top:e.clientY+10+'px'})
      return
    }
    const [x,y]=pos(e)
    const note={id:uid(),text:payload[0],x,y,color:item.color,scale:item.scale,angle:item.angle,marks:[[payload[1]]]}
    src[r][c]=['','']
    selected=new Set([item.cells?note.id:item.id])
    state.items=g.initial.map(i=>i!==item?i:item.cells?pack(item,src):{...item,x,y})
    if(item.cells)state.items.push(note)
    render()
    return
  }
  const {item:target,r:y,c:x,u,v,rect,el}=hit
  const same=target===item
  if((axis&&!same)||(same&&!item.cells))return
  const grid=same?src:unpack(target)
  const row=axis?axis==='row':Math.min(v,1-v)<.22&&Math.min(v,1-v)<=Math.min(u,1-u)*rect.width/rect.height
  const col=axis?!row:!row&&Math.min(u,1-u)<.16
  const index=row?y+Number(v>.5):x+Number(u>.5)
  if(!final){
    const last=layout(target)(grid.length-1,grid[0].length-1)
    const pos=row?{x:-rect.pad,y:rect.y+(v>.5?rect.height:0)-2,width:last.x+last.width+rect.pad,height:4}:
      col?{x:rect.x+(u>.5?rect.width:0)-2,y:-rect.pad,width:4,height:last.y+last.height+rect.pad}:rect
    svg('rect',{...pos,id:'dropLine',fill:'#b9a5ff',opacity:row||col?1:.4,'pointer-events':'none'},el)
    return
  }
  if(axis){
    const move=(list,from)=>list.splice(index-Number(index>from),0,list.splice(from,1)[0])
    if(row)move(grid,r)
    else grid.forEach(line=>move(line,c))
  }else{
    if(!row&&!col&&same&&r===y&&c===x)return
    if((grid.length+Number(row))*(grid[0].length+Number(col))>5000)return toast('Table too large')
    src[r][c]=row||col?['','']:grid[y][x]
    if(row)grid.splice(index,0,grid[0].map((_,j)=>j===x?payload:['','']))
    else if(col)grid.forEach((line,j)=>line.splice(index,0,j===y?payload:['','']))
    else grid[y][x]=payload
  }
  state.items=g.initial.map(i=>i===target?pack(target,grid):i===item?item.cells||src[0][0][0]?pack(item,src):null:i).filter(Boolean)
  selected=new Set(members(target.id))
  render()
}

// Simplify corners first, so recognition is independent of pointer sampling speed.
function tidy(points){
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
  const first=points[0],last=points.at(-1)
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const [x,y] of points){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
  const size=Math.hypot(r-l,b-t)
  if(!size)return points
  function corners(a,z,depth=0){
    const [x,y]=points[a],dx=points[z][0]-x,dy=points[z][1]-y
    let best=size*.055,k
    for(let j=a+1;j<z;j++){
      const [u,v]=points[j],q=clamp(((u-x)*dx+(v-y)*dy)/(dx*dx+dy*dy||1),0,1)
      const d=Math.hypot(u-x-q*dx,v-y-q*dy)
      if(d>best){best=d;k=j}
    }
    return k&&depth<10?[...corners(a,k,depth+1),...corners(k,z,depth+1)]:[points[a]]
  }
  const p=corners(0,points.length-1)
  if(dist(first,last)<size*.23&&p.length>=3){
    if(p.length>3&&dist(first,p.at(-1))<size*.16)p.pop()
    if(p.length===3)return [...p,first]
    const cx=(l+r)/2,cy=(t+b)/2,rx=(r-l)/2,ry=(b-t)/2
    const err=points.reduce((s,[x,y])=>s+Math.abs(Math.hypot((x-cx)/rx,(y-cy)/ry)-1),0)/points.length
    if(err<.105)return Array.from({length:97},(_,i)=>[cx+rx*Math.cos(i*Math.PI/48),cy+ry*Math.sin(i*Math.PI/48)])
    return [[l,t],[r,t],[r,b],[l,b],[l,t]]
  }
  if(p.length>=3&&p.length<=6){
    const tip=p[1],d=dist(first,tip)
    if(d>size*.72&&[...p.slice(2),last].every(a=>dist(a,tip)<d*.48)){
      const angle=Math.atan2(first[1]-tip[1],first[0]-tip[0])
      const wing=s=>[tip[0]+d*.22*Math.cos(angle+s),tip[1]+d*.22*Math.sin(angle+s)]
      return [first,tip,wing(.55),tip,wing(-.55)]
    }
  }
  if(p.length===1)return [first,last]
  const mid=points.reduce((a,b)=>Math.abs(dist(first,a)-dist(last,a))<Math.abs(dist(first,b)-dist(last,b))?a:b)
  return Array.from({length:49},(_,i)=>first.map((v,j)=>{
    const q=i/48
    return (1-q)**2*v+2*q*(1-q)*(2*mid[j]-(v+last[j])/2)+q*q*last[j]
  }))
}

let flight,playing=-1,found=[],resultIndex=0,previousQuiet
function stopFlight(){cancelAnimationFrame(flight)}
function fly(view){
  stopFlight()
  const from={...cam},start=performance.now()
  const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:440
  function frame(now){
    const t=clamp((now-start)/duration,0,1),q=t*t*(3-2*t)
    cam.x=from.x+(view.x-from.x)*q
    cam.y=from.y+(view.y-from.y)*q
    cam.z=from.z*(view.z/from.z)**q
    camera()
    if(t<1)flight=requestAnimationFrame(frame)
    else {Object.assign(cam,{x:view.x,y:view.y,z:view.z});camera();dirty()}
  }
  flight=requestAnimationFrame(frame)
}
function findText(step){
  world.querySelector('.searchHit')?.remove()
  const s=$('query').value.toLowerCase()
  if(!step){
    found=[]
    if(s)for(const item of state.items)if(item.text!==undefined)
      cellsOf(item).forEach((row,r)=>row.forEach((v,c)=>{if(v.toLowerCase().includes(s))found.push({item,r,c})}))
    resultIndex=0
  }
  if(!found.length){$('count').textContent=s?'No matches':'';stopFlight();return}
  resultIndex=(resultIndex+step+found.length)%found.length
  $('count').textContent=(resultIndex+1)+' / '+found.length
  const {item,r,c}=found[resultIndex]
  const g=world.querySelector('[data-id="'+item.id+'"]')
  if(!g)return findText(0)
  const rect=layout(item)(r,c)
  svg('rect',{...rect,class:'searchHit',fill:'#ffde6e',opacity:.25,rx:7,'pointer-events':'none'},g)
  const p=new DOMPoint(rect.x+rect.width/2,rect.y+rect.height/2).matrixTransform(g.getScreenCTM())
  const [x,y]=point(p.x,p.y),z=clamp(Math.min(1.35,innerWidth*.7/rect.width,innerHeight*.6/rect.height)/(item.scale||1),.001,1024)
  fly({x,y,z})
}
function closeFind(){
  $('findBar').hidden=true
  $('query').blur()
  world.querySelector('.searchHit')?.remove()
  found=[]
}
function showViews(){
  const views=state.views??=[]
  $('views').replaceChildren()
  $('playDeck').disabled=!views.length
  if(!views.length)$('views').textContent='Frame the canvas, then save your first view. Use ← and → during playback.'
  views.forEach((v,i)=>{
    const row=document.createElement('div'),input=document.createElement('input')
    input.value=v.name
    input.oninput=()=>{v.name=input.value;dirty()}
    row.append(input)
    function action(label,fn,disabled){
      const b=document.createElement('button')
      b.textContent=label;b.disabled=!!disabled
      b.onclick=()=>{fn();dirty();showViews()}
      row.append(b)
    }
    const move=j=>views.splice(j,0,views.splice(i,1)[0])
    action('↑',()=>move(i-1),!i)
    action('↓',()=>move(i+1),i===views.length-1)
    action('Go',()=>{$('deck').close();fly(v)})
    action('Remove',()=>views.splice(i,1))
    $('views').append(row)
  })
}
function present(index){
  if(!state.views?.length){$('presentation').click();return}
  closeFind()
  if(playing<0){
    previousQuiet=document.body.classList.contains('quiet')
    document.body.classList.add('quiet')
    selected.clear();selectionBox()
  }
  playing=clamp(index,0,state.views.length-1)
  const view=state.views[playing]
  fly(view)
  toast((playing+1)+' / '+state.views.length+'   '+view.name)
}
function resetExtras(){
  stopFlight();closeFind()
  if(playing>=0)document.body.classList.toggle('quiet',previousQuiet)
  playing=-1
  endRecording()
}
function initExtras(){
  document.querySelector('#radial [data-action=files]').hidden=false
  $('gridLines').checked=showGrid()
  $('gridLines').onchange=e=>{localStorage.setItem('tableGrid',e.target.checked?'on':'off');render()}
  editor.addEventListener('selectionchange',refreshFormat)
  Array.from($('format').children).forEach((el,i)=>el.onmousedown=e=>{e.preventDefault();toggleMark(i)})
  $('query').oninput=()=>findText(0)
  $('prev').onclick=()=>findText(-1)
  $('next').onclick=()=>findText(1)
  $('closeFind').onclick=closeFind
  $('presentation').onclick=()=>{closePanels();showViews();$('deck').showModal()}
  $('capture').onclick=()=>{
    state.views.push({...cam,name:'View '+(state.views.length+1)})
    dirty();$('deck').close();toast('View saved')
  }
  $('playDeck').onclick=()=>{$('deck').close();present(0)}
  $('closeDeck').onclick=()=>$('deck').close()
  stage.addEventListener('pointerdown',()=>{stopFlight();closeFind()},true)
  stage.addEventListener('wheel',stopFlight,true)
  window.addEventListener('keydown',e=>{
    if(gesture||document.querySelector('dialog[open]'))return
    const key=e.key.toLowerCase()
    if((e.ctrlKey||e.metaKey)&&key==='f'){
      finishText();closePanels();$('findBar').hidden=false;$('query').focus();$('query').select();findText(0)
    }else if(!$('findBar').hidden&&key==='escape')closeFind()
    else if(e.target===$('query')&&key==='enter')findText(e.shiftKey?-1:1)
    else if(e.target.matches('input,textarea,select')||e.ctrlKey||e.metaKey||e.altKey)return
    else if(key==='s'){
      const hit=lookup(targetId(mouseX,mouseY))
      if(hit?.points&&!e.repeat)replace(state.items.map(i=>i===hit?{...i,points:tidy(i.points),smooth:0}:i))
    }else if(key==='f5'){closePanels();present(0)}
    else if(playing>=0&&key==='escape')resetExtras()
    else if(playing>=0&&['arrowleft','arrowright'].includes(key))present(playing+(key==='arrowleft'?-1:1))
    else if(key==='r'){if(!e.repeat)startRecording()}
    else return
    e.preventDefault();e.stopImmediatePropagation()
  },true)
  initMedia()
}
