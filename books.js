'use strict'
const gallery=$('library'), grid=$('bookGrid'), promptBook=$('bookPrompt')
const dateFormat=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})
let transferBusy=false

function report(message){
  if(gallery.open) $('bookMessage').textContent=message
  else toast(message)
}
function flushCurrent(){
  finishText()
  if(save()) return true
  report('Could not save your sketch. Check the available disk space and try again.')
  return false
}
function activate(result,stay=false){
  if(!result||result.error){
    report('Unable to open this sketch. Your current sketch is still available.')
    return
  }
  if(activeId!==result.id){
    resetExtras()
    activeId=result.id
    state=result.sketch
    cam=state.camera
    origin.x=cam.x
    origin.y=cam.y
    state.screenText??=true
    state.screenWidth??=true
    layers=state.sky??=depths.map(()=>({x:0,y:0}))
    past.length=future.length=0
    selected.clear()
    lastTap=null
    tool='pen'
    space=false
    render()
    camera()
  }
  if(stay) populate()
  else if(gallery.open) gallery.close()
}
function createSketch(){
  if(transferBusy||gesture||promptBook.open||!flushCurrent()) return
  closePanels()
  activate(window.book.library('new'))
}
function showBooks(){
  if(gallery.open||gesture||!flushCurrent()) return
  closePanels()
  gallery.showModal()
  populate()
}
function closeCardMenus(){
  grid.querySelectorAll('.bookActions').forEach(el=>el.hidden=true)
}
function ask(card,op){
  const deleting=op==='delete'
  const name=card.querySelector('.bookName').textContent
  const input=$('bookName')
  promptBook.querySelector('h2').textContent=deleting?'Delete “'+name+'”?':'Rename sketch'
  input.value=name
  input.hidden=input.disabled=deleting
  $('acceptBook').textContent=deleting?'Delete':'Save'
  $('acceptBook').classList.toggle('danger',deleting)
  promptBook.returnValue=''
  promptBook.onclose=()=>{
    if(promptBook.returnValue!=='ok') return
    const id=card.dataset.id
    const result=window.book.library(op,id,input.value)
    if(result.error) return report('The change could not be saved.')
    if(deleting) activate(result,true)
    else {
      if(activeId===id){state.name=result;controls()}
      populate()
    }
  }
  promptBook.showModal()
  if(!deleting){input.focus();input.select()}
}
async function transfer(op,id){
  if(transferBusy) return
  transferBusy=true
  gallery.inert=true
  try {
    const result=await window.book.transfer(op,id)
    if(!result) return
    if(result.error) return report(op==='import'?'Could not open that .starling file. Check its format and version.':'Could not save the file. Choose a different location.')
    if(op==='import') activate(result)
    else report('Editable sketch exported.')
  } finally { gallery.inert=false;transferBusy=false }
}

// Only build previews for visible cards. Use the same SVG geometry as the canvas.
const previews=new IntersectionObserver(entries=>{
  for(const entry of entries){
    const card=entry.target
    if(!card.isConnected) continue
    const preview=card.querySelector('.preview')
    if(!entry.isIntersecting){preview.replaceChildren();continue}
    const sketch=window.book.library('read',card.dataset.id)
    if(sketch.error){
      card.querySelector('.bookName').textContent='Unavailable sketch'
      card.querySelector('.openBook').disabled=true
      continue
    }
    card.querySelector('.bookName').textContent=sketch.name
    preview.replaceChildren()
    const base=sketch.items[0]
    if(!base) continue
    const group=svg('g',{},preview)
    for(const item of sketch.items) draw(item,group,base)
    const b=group.getBBox()
    const edge=sketch.items.reduce((v,i)=>Math.max(v,(i.width||0)*(i.scale||1)/2),0)
    const pad=edge+Math.max(b.width,b.height,edge,0.00001)*.15
    preview.setAttribute('viewBox',[b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad].join(' '))
  }
},{root:grid})
function populate(){
  closeCardMenus()
  $('bookMessage').textContent=''
  const list=window.book.library('list')
  if(list.error) return report('Could not read the sketchbook folder.')
  previews.disconnect()
  grid.replaceChildren()
  list.sort((a,b)=>Number(b.id===activeId)-Number(a.id===activeId))
  for(const {id,modified} of list){
    const card=$('bookCard').content.firstElementChild.cloneNode(true)
    card.dataset.id=id
    card.classList.toggle('current',id===activeId)
    card.querySelectorAll('[data-icon]').forEach(el=>icon(el,el.dataset.icon))
    card.querySelector('time').textContent=(id===activeId?'Current · ':'')+dateFormat.format(modified)
    card.querySelector('.openBook').onclick=()=>activate(window.book.library('open',id))
    const actions=card.querySelector('.bookActions')
    card.querySelector('.bookMenu').onclick=()=>{
      const hidden=actions.hidden
      closeCardMenus()
      actions.hidden=!hidden
    }
    actions.onclick=e=>{
      const op=e.target.closest('button')?.dataset.action
      if(!op) return
      closeCardMenus()
      if(op==='export') transfer(op,id)
      else if(op==='duplicate') activate(window.book.library(op,id),true)
      else ask(card,op)
    }
    grid.append(card)
    previews.observe(card)
  }
}
gallery.addEventListener('click',e=>{
  if(!e.target.closest('.bookMenu')) closeCardMenus()
})
gallery.onclose=()=>{previews.disconnect();grid.replaceChildren()}
gallery.oncancel=e=>{if(transferBusy)e.preventDefault()}
$('books').onclick=showBooks
$('closeBooks').onclick=()=>gallery.close()
$('newBook').onclick=createSketch
$('importBook').onclick=()=>transfer('import')
$('bookName').onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();$('acceptBook').click()}
}
window.addEventListener('keydown',e=>{
  if(promptBook.open||$('deck').open||$('explorer').open) return
  if((e.ctrlKey||e.metaKey)&&['o','n'].includes(e.key.toLowerCase())){
    e.preventDefault()
    e.stopPropagation()
    if(!e.repeat) e.key.toLowerCase()==='n'?createSketch():showBooks()
  }
},true)
