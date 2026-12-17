'use strict'

function selectionText(items){
  return items.filter(i=>i.text!==undefined).map(i=>{
    if(!i.cells) return i.text
    return i.cells.map(row=>row.map(value=>/["\t\r\n]/.test(value)
      ? '"'+value.replaceAll('"','""')+'"' : value).join('\t')).join('\n')
  }).join('\n')
}

async function selectionPng(output,b){
  const pad=Math.max(b.width,b.height)*.02||1
  const w=b.width+2*pad,h=b.height+2*pad
  const scale=Math.min(4096/Math.max(w,h),Math.max(1,cam.z))
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil(w*scale)
  canvas.height=Math.ceil(h*scale)
  output.setAttribute('viewBox',[b.x-pad,b.y-pad,w,h].join(' '))
  output.setAttribute('width',canvas.width)
  output.setAttribute('height',canvas.height)
  await embedFont(output)
  const img=new Image()
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(output))
  await img.decode()
  canvas.getContext('2d').drawImage(img,0,0)
  return canvas.toDataURL().split(',')[1]
}

let copying
async function writeSelection(items){
  // Measure only the selection, in canvas units, before any asynchronous work.
  const output=document.createElementNS(stage.namespaceURI,'svg')
  const layer=svg('g',{},output)
  for(const item of items) draw(item,layer)
  stage.append(output)
  let b
  try { b=drawingBounds(layer,items) } finally { output.remove() }
  const x=origin.x+b.x+b.width/2,y=origin.y+b.y+b.height/2
  const objects=items.map(i=>({...i,x:i.x-x,y:i.y-y}))
  const image=items.some(i=>i.text===undefined)?await selectionPng(output,b):null
  await window.book.copy({items:objects,text:selectionText(items),image})
}

function copySelection(){
  closePanels()
  if(copying||gesture||writing) return
  const items=state.items.filter(i=>selected.has(i.id))
  if(!items.length) return toast('Select something to copy first')
  copying=writeSelection(items).then(()=>toast('Copied')).catch(()=>toast('Could not copy selection'))
    .finally(()=>{copying=null})
}
$('copy').onclick=copySelection

function pasteObjects(objects){
  const groups=new Map(),ids=new Map(objects.map(o=>[o.id,uid()]))
  const copies=objects.map(i=>{
    const item={...i,id:ids.get(i.id),x:cam.x+i.x,y:cam.y+i.y}
    if(i.cue&&ids.has(i.cue.id))item.cue={...i.cue,id:ids.get(i.cue.id)}
    if(i.group){
      if(!groups.has(i.group)) groups.set(i.group,uid())
      item.group=groups.get(i.group)
    }
    return item
  })
  choose('select')
  selected=new Set(copies.map(i=>i.id))
  replace([...state.items,...copies])
}

// Limit expansion from merged cells and keep large sheets from freezing the SVG canvas.
const maxPasteCells=5000
function checkArea(rows,cols){
  if(rows*cols>maxPasteCells) throw new RangeError('Copy a smaller range (up to 5,000 cells)')
}
function rectangular(rows){
  const cols=rows.reduce((n,row)=>Math.max(n,row.length),0)
  checkArea(rows.length,cols)
  if(rows.length*cols<2) return null
  return rows.map(row=>Array.from({length:cols},(_,i)=>row[i]??''))
}
function tabularText(text){
  if(!text.includes('\t')) return null
  // Excel and Sheets quote fields containing tabs, line breaks or double quotes.
  const rows=[]
  let row=[], value='', quoted=false
  text=text.replace(/\n$/,'')
  for(let i=0;i<text.length;i++){
    const ch=text[i]
    if(quoted){
      if(ch!=='"') value+=ch
      else if(text[i+1]==='"'){value+='"';i++}
      else quoted=false
    } else if(ch==='"'&&!value) quoted=true
    else if(ch==='\t'||ch==='\n'){
      row.push(value)
      value=''
      if(ch==='\n'){rows.push(row);row=[]}
    } else value+=ch
  }
  if(quoted) return null
  row.push(value)
  rows.push(row)
  // Preserve ordinary prose and tab-indented source code as text.
  if(rows.some(r=>r.length!==rows[0].length)||rows.every(r=>!r[0].trim())) return null
  return rectangular(rows)
}
function htmlContent(html){
  if(!html) return {}
  // Template contents stay inert. Only strings and numeric spans leave this fragment.
  const template=document.createElement('template')
  template.innerHTML=html
  const root=template.content
  root.querySelectorAll('style,script,noscript').forEach(el=>el.remove())
  root.querySelectorAll('br').forEach(el=>el.replaceWith('\n'))
  const table=root.querySelector('table')
  if(!table) return {text:root.textContent.trim()}
  const rows=[]
  for(const [r,tr] of Array.from(table.rows).entries()){
    const row=rows[r]??=[]
    let c=0
    for(const cell of tr.cells){
      while(row[c]!==undefined)c++
      const height=cell.rowSpan||table.rows.length-r, width=cell.colSpan
      checkArea(r+height,c+width)
      for(let y=r;y<r+height;y++){
        const cells=rows[y]??=[]
        for(let x=c;x<c+width;x++) cells[x]=''
      }
      row[c]=cell.textContent.trim()
      c+=width
    }
  }
  return {cells:rectangular(rows),text:rows.map(row=>row.join('\t')).join('\n')}
}
function pasteTableAtCaret(cells){
  const {note,r,c}=writing
  const old=cellsOf(note)
  const height=Math.max(old.length,r+cells.length),width=Math.max(old[0].length,c+cells[0].length)
  checkArea(height,width)
  const grid=Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>
    cells[y-r]?.[x-c]??old[y]?.[x]??''))
  const marks=grid.map((row,y)=>row.map((_,x)=>cells[y-r]?.[x-c]!==undefined?'':note.marks?.[y]?.[x]||''))
  const item={...note,cells:grid,text:grid[0][0],marks}
  writing=null
  refreshFormat()
  editor.hidden=true
  selected=new Set(members(item.id))
  const items=state.items.slice(),index=items.findIndex(i=>i.id===item.id)
  items[index<0?items.length:index]=item
  replace(items)
}
function pasteNote(text,cells){
  const item={id:uid(),color:state.color,text:cells?cells[0][0]:text}
  if(cells) item.cells=cells
  const grid=cellsOf(item), last=layout(item)(grid.length-1,grid[0].length-1)
  const w=last.x+last.width+last.pad,h=last.y+last.height+last.pad
  item.scale=Math.min(textScale(),innerWidth*.75/w/cam.z,innerHeight*.7/h/cam.z)
  item.x=cam.x-(w/2-last.pad)*item.scale
  item.y=cam.y-(h/2-last.pad)*item.scale
  choose('select')
  selected.add(item.id)
  replace([...state.items,item])
}
function pasteContent(data,plain=false){
  if(data.objects) return pasteObjects(data.objects)
  const parsed=plain&&data.text?{}:htmlContent(data.html)
  const text=(data.text||parsed.text||'').replace(/\r\n?/g,'\n')
  const cells=plain?null:parsed.cells||tabularText(text)
  if(cells&&writing&&(writing.note.cells||!editor.value)) return pasteTableAtCaret(cells)
  if(!cells&&!plain&&data.image) return pasteImage(data.image,activeId)
  if(cells||text.trim()) return pasteNote(text,cells)
  toast(plain?'No text on the clipboard':'Copy an image, text or a table first')
}
function pasteError(error){
  toast(error instanceof RangeError?error.message:'Could not read the clipboard. Try copying again.')
}
async function pasteClipboard(plain=false){
  const id=activeId
  closePanels()
  try {
    if(copying) await copying
    const data=await window.book.clipboard(plain)
    if(id===activeId&&!gesture&&!writing&&!$('library').open) pasteContent(data,plain)
  } catch(error){pasteError(error)}
}
$('paste').onclick=()=>pasteClipboard()

// Keep native text editing (including selection replacement and undo) inside notes.
window.addEventListener('paste',e=>{
  if(gesture||$('library').open||e.target.matches?.('input')) return
  const data=e.clipboardData
  if(!data) return
  const text=data.getData('text/plain'),html=data.getData('text/html')
  const file=Array.from(data.files).find(f=>/^image\/(png|jpeg|webp)$/.test(f.type))
  try {
    if(writing){
      const cells=htmlContent(html).cells||tabularText(text.replace(/\r\n?/g,'\n'))
      if(cells&&(writing.note.cells||!editor.value)){
        e.preventDefault()
        pasteTableAtCaret(cells)
        return
      }
      if(text||!file) return
    }
    e.preventDefault()
    if(!file) return pasteContent({text,html})
    const id=activeId
    const reader=new FileReader()
    reader.onload=()=>{
      if(activeId!==id||gesture||$('library').open) return
      try {pasteContent({text,html,image:reader.result})} catch(error){pasteError(error)}
    }
    reader.readAsDataURL(file)
  } catch(error){e.preventDefault();pasteError(error)}
})
