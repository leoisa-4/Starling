const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')

const validId=id=>typeof id==='string' && /^[a-f0-9-]{36}$/i.test(id)
const number=n=>Number.isFinite(n)&&Math.abs(n)<1e14
const xy=p=>p&&number(p.x)&&number(p.y)
const color=c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)
const title=name=>name.trim().slice(0,60)||'Untitled sketch'
const blank=()=>({items:[],name:'Untitled sketch',color:'#ffffff',width:4,smooth:65,camera:{x:0,y:0,z:1}})

function validate(s){
  function check(ok){
    if(!ok) throw Error('Invalid Starling sketch')
  }
  check(s&&Array.isArray(s.items)&&typeof s.name==='string'&&color(s.color))
  check(xy(s.camera)&&number(s.camera.z)&&s.camera.z>=.001&&s.camera.z<=1024)
  check(number(s.width)&&s.width>0&&number(s.smooth)&&s.smooth>=0&&s.smooth<=100)
  check(s.sky===undefined||(Array.isArray(s.sky)&&s.sky.length===3&&s.sky.every(xy)))
  check(!s.views||Array.isArray(s.views)&&s.views.every(v=>xy(v)&&number(v.z)&&v.z>=.001&&v.z<=1024&&typeof v.name==='string'))
  const ids=new Set()
  for(const i of s.items){
    check(xy(i)&&validId(i.id)&&!ids.has(i.id)&&(!i.group||validId(i.group)))
    ids.add(i.id)
    check(i.scale===undefined||(number(i.scale)&&i.scale>0))
    check(i.angle===undefined||number(i.angle))
    check([i.image,i.text,i.points,i.file].filter(v=>v!==undefined).length===1)
    if(i.file!==undefined){
      const f=i.file
      check(f&&typeof f.name==='string'&&['audio','video','image','pdf','text','model','other'].includes(f.kind)&&number(i.w)&&number(i.h)&&i.w>0&&i.h>0)
      check(validId(f.token)||typeof f.data==='string'&&/^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]*=*$/.test(f.data))
      check(!f.token||f.data===undefined)
    } else if(i.image!==undefined){
      check(typeof i.image==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(i.image))
      check(number(i.w)&&number(i.h)&&i.w>0&&i.h>0)
    } else {
      check(color(i.color))
      if(i.text!==undefined){
        check(typeof i.text==='string')
        check(!i.marks||Array.isArray(i.marks)&&i.marks.every(row=>Array.isArray(row)&&row.every(m=>typeof m==='string'&&/^[0-9a-f]*$/.test(m))))
        check(!i.cue||validId(i.cue.id)&&number(i.cue.time))
        if(i.cells!==undefined){
          check(Array.isArray(i.cells)&&i.cells[0]?.length&&i.cells.every(row=>
            Array.isArray(row)&&row.length===i.cells[0].length&&row.every(v=>typeof v==='string')))
        }
      } else {
        check(number(i.width)&&i.width>0&&number(i.smooth)&&i.smooth>=0&&i.smooth<=100)
        check(Array.isArray(i.points)&&i.points.length&&i.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(number)))
      }
    }
  }
  s.name=title(s.name)
  return s
}

function decode(raw){
  const doc=JSON.parse(raw)
  if(doc.format!=='starling'||doc.version!==1) throw Error('Unsupported file format')
  return validate(doc.sketch)
}
function atomic(file,text){
  fs.writeFileSync(file+'.tmp',text,{flush:true})
  fs.renameSync(file+'.tmp',file)
}

module.exports=function library(home){
  const dir=path.join(home,'sketchbooks')
  const activeFile=path.join(dir,'current')
  const legacy=path.join(home,'sketch.json')
  let active
  function file(id){
    if(!validId(id)) throw Error('Invalid sketch ID')
    return path.join(dir,id+'.starling')
  }
  const read=id=>decode(fs.readFileSync(file(id),'utf8'))
  function write(id,sketch){
    atomic(file(id),JSON.stringify({format:'starling',version:1,sketch}))
  }
  function select(id){
    const sketch=read(id)
    atomic(activeFile,id)
    active=id
    return {id,sketch}
  }
  function create(sketch){
    const id=randomUUID()
    write(id,sketch)
    return select(id)
  }
  function list(){
    return fs.readdirSync(dir).filter(n=>n.endsWith('.starling')&&validId(n.slice(0,-9)))
      .map(n=>{
        const id=n.slice(0,-9)
        return {id,modified:fs.statSync(file(id)).mtimeMs}
      }).sort((a,b)=>b.modified-a.modified)
  }
  function init(){
    fs.mkdirSync(dir,{recursive:true})
    if(fs.existsSync(activeFile)){
      const id=fs.readFileSync(activeFile,'utf8')
      if(validId(id)&&fs.existsSync(file(id))) return select(id)
    }
    const [last]=list()
    if(last) return select(last.id)
    // Migrate only once. The older app's file stays available as a backup.
    return create(fs.existsSync(legacy)?validate(JSON.parse(fs.readFileSync(legacy,'utf8'))):blank())
  }
  function action(op,id,value){
    switch(op){
      case 'init': return init()
      case 'list': return list()
      case 'read': return read(id)
      case 'open': return select(id)
      case 'new': return create(blank())
      case 'save':
        if(id!==active) throw Error('Sketch changed')
        write(id,validate(value))
        return true
      case 'rename': {
        const sketch=read(id)
        sketch.name=title(value)
        write(id,sketch)
        return sketch.name
      }
      case 'duplicate': {
        const sketch=read(id)
        sketch.name=sketch.name.slice(0,53)+' (copy)'
        return create(sketch)
      }
      case 'delete': {
        const previous=active
        if(id===active){
          const next=list().find(s=>s.id!==id)
          if(next) select(next.id)
          else create(blank())
        }
        try {fs.unlinkSync(file(id))}
        catch(error){select(previous);throw error}
        return {id:active,sketch:read(active)}
      }
      default: throw Error('Unknown sketchbook action')
    }
  }
  return {action,importFile:source=>create(decode(fs.readFileSync(source,'utf8'))),
    exportFile:(id,target)=>{
      if(path.dirname(path.resolve(target)).toLowerCase()===dir.toLowerCase()) throw Error('Choose a folder outside the library')
      fs.copyFileSync(file(id),target)
    }}
}

module.exports.validateItems=items=>validate({...blank(),items}).items
