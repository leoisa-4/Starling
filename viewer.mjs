export async function viewer(v,api){
  const res=await fetch(api.src)
  if(!res.ok)throw Error('Missing file')
  const {root,bar,file}=v,{node,button,fileApi}=api
  if(file.kind==='text'){
    node('div',root,'trackName',file.name)
    const pre=node('pre',root)
    const reader=res.body.getReader(),decoder=new TextDecoder()
    let text=''
    while(text.length<80000){
      const {done,value}=await reader.read()
      if(done)break
      text+=decoder.decode(value,{stream:true})
    }
    reader.cancel()
    const cut=text.length>=80000
    text=text.slice(0,80000)
    const ext=file.name.split('.').pop().toLowerCase()
    const html=await fileApi('code',text,ext)
    if(html)pre.innerHTML=html // Only escaped highlight.js output from the main process.
    else pre.textContent=text
    if(cut)pre.append('\n… Preview truncated')
    button(bar,'Read',e=>{
      const active=pre.classList.toggle('interact')
      root.classList.toggle('engaged',active)
      e.target.textContent=active?'Done':'Read'
    })
    return
  }
  const bytes=await res.arrayBuffer()
  if(v.dead)return
  if(file.kind==='pdf')return pdf(v,api,bytes)
  return model(v,api,bytes)
}

async function pdf(v,{node,button,pull},bytes){
  const lib=await import('./node_modules/pdfjs-dist/build/pdf.mjs')
  const base=new URL('./node_modules/pdfjs-dist/',import.meta.url).href
  lib.GlobalWorkerOptions.workerSrc=base+'build/pdf.worker.mjs'
  const job=lib.getDocument({data:bytes,isEvalSupported:false,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/'})
  v.dispose=()=>job.destroy()
  const doc=await job.promise
  if(v.dead)return job.destroy()
  const {root,bar}=v
  const page=node('canvas',root,'page')
  let number=1,busy=false
  async function show(n){
    if(busy||n<1||n>doc.numPages)return
    busy=true
    try{
      const p=await doc.getPage(n)
      const size=p.getViewport({scale:1})
      const viewport=p.getViewport({scale:1800/Math.max(size.width,size.height)})
      page.width=viewport.width;page.height=viewport.height
      await p.render({canvasContext:page.getContext('2d'),viewport}).promise
      number=n
      info.textContent=n+' / '+doc.numPages
      back.disabled=n===1;next.disabled=n===doc.numPages
    }finally{busy=false}
  }
  const back=button(bar,'‹',()=>show(number-1),'Previous page')
  const info=node('small',bar)
  const next=button(bar,'›',()=>show(number+1),'Next page')
  button(bar,'▣ Page',()=>{},'Drag page to canvas').onpointerdown=e=>pull(e,page)
  const crop=button(bar,'Crop',()=>{
    page.classList.toggle('interact')
    root.classList.toggle('engaged')
    crop.classList.toggle('active')
  },'Drag a rectangle, then drag the selection out')
  let start,selection
  const box=node('div',root,'crop')
  box.hidden=true
  function reset(){
    box.hidden=true;start=selection=null
    if(page.classList.contains('interact'))crop.click()
  }
  page.onpointerdown=e=>{
    if(!page.classList.contains('interact'))return
    const scale=Math.min(page.clientWidth/page.width,page.clientHeight/page.height)
    const left=(page.clientWidth-page.width*scale)/2,top=(page.clientHeight-page.height*scale)/2
    const coords=p=>[Math.max(left,Math.min(page.clientWidth-left,p.offsetX)),Math.max(top,Math.min(page.clientHeight-top,p.offsetY))]
    const [x,y]=coords(e)
    if(selection&&x>=selection.x&&x<=selection.x+selection.w&&y>=selection.y&&y<=selection.y+selection.h){
      const canvas=document.createElement('canvas')
      canvas.width=selection.w/scale;canvas.height=selection.h/scale
      canvas.getContext('2d').drawImage(page,-(selection.x-left)/scale,-(selection.y-top)/scale)
      reset();pull(e,canvas);return
    }
    start=[x,y];selection=null;box.hidden=true
    page.setPointerCapture(e.pointerId)
    page.onpointermove=p=>{
      if(!start)return
      const [a,b]=coords(p),w=Math.abs(a-x),h=Math.abs(b-y)
      if(w<2||h<2)return
      selection={x:Math.min(x,a),y:Math.min(y,b),w,h}
      Object.assign(box.style,{left:selection.x+'px',top:selection.y+'px',width:w+'px',height:h+'px'})
      box.hidden=false
    }
    page.onlostpointercapture=()=>{start=null}
  }
  bar.addEventListener('click',e=>{if(e.target!==crop||!page.classList.contains('interact'))reset()})
  await show(1)
}

async function model(v,{node,button},bytes){
  const T=await import('three')
  const manager=new T.LoadingManager()
  manager.setURLModifier(url=>{
    if(!/^(blob:|data:)/.test(url))throw Error('Use a self-contained model')
    return url
  })
  let object
  const ext=v.file.name.split('.').pop().toLowerCase()
  if(ext==='obj'){
    const {OBJLoader}=await import('./node_modules/three/examples/jsm/loaders/OBJLoader.js')
    object=new OBJLoader(manager).parse(new TextDecoder().decode(bytes))
  }else if(ext==='stl'){
    const {STLLoader}=await import('./node_modules/three/examples/jsm/loaders/STLLoader.js')
    object=new T.Mesh(new STLLoader(manager).parse(bytes),new T.MeshStandardMaterial({color:0xc2baff}))
  }else{
    const {GLTFLoader}=await import('./node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    object=(await new GLTFLoader(manager).parseAsync(bytes,'')).scene
  }
  if(v.dead)return
  const {root,bar}=v
  const canvas=node('canvas',root,'orbit')
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})
  renderer.setSize(920,720,false)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,460/360,.01,100)
  const light=new T.DirectionalLight(0xffeddb,2.4)
  light.position.set(3,5,4)
  const sphere=new T.Box3().setFromObject(object).getBoundingSphere(new T.Sphere())
  const pivot=new T.Group()
  object.position.sub(sphere.center)
  pivot.add(object);pivot.scale.setScalar(1/(sphere.radius||1))
  scene.add(pivot,light,new T.HemisphereLight(0xe4efff,0x8977aa,1.8))
  camera.position.z=3
  const draw=()=>renderer.render(scene,camera)
  draw()
  button(bar,'Orbit',e=>{
    const active=canvas.classList.toggle('interact')
    root.classList.toggle('engaged',active)
    e.target.textContent=active?'Done':'Orbit'
  })
  canvas.onpointerdown=e=>{
    if(!canvas.classList.contains('interact'))return
    canvas.setPointerCapture(e.pointerId)
    const {x,y}=pivot.rotation
    canvas.onpointermove=p=>{
      if(canvas.hasPointerCapture(p.pointerId)){
        pivot.rotation.set(x+(p.clientY-e.clientY)*.012,y+(p.clientX-e.clientX)*.012,0)
        draw()
      }
    }
  }
  canvas.onwheel=e=>{
    if(!canvas.classList.contains('interact'))return
    e.preventDefault()
    camera.position.z=Math.max(1.2,Math.min(14,camera.position.z*Math.exp(e.deltaY*.001)))
    draw()
  }
  v.dispose=()=>{
    object.traverse(o=>{
      o.geometry?.dispose()
      for(const m of [o.material].flat())if(m){
        for(const value of Object.values(m))if(value?.isTexture)value.dispose()
        m.dispose()
      }
    })
    renderer.dispose()
  }
}
