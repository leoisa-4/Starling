// Run with node profile.js. Isolated, synthetic scene. No user sketch or clipboard data.
const {_electron}=require('playwright-core')
const fs=require('node:fs')
const path=require('node:path')
async function run(){
  const dir=fs.mkdtempSync(path.resolve('.test-'))
  const app=await _electron.launch({args:['.'],env:{...process.env,STARLING_TEST_DIR:dir}})
  try {
    const p=await app.firstWindow()
    await p.bringToFront()
    await p.waitForFunction(()=>document.querySelector('#percent').textContent)
    console.log(await p.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]))
    for(const [scene,z] of [['empty',1024],['mixed',1],['mixed',1024],['detail',1024],['long',1024]]){
      const metrics=await p.evaluate(async ({scene,z})=>{
        await document.fonts.ready
        state.items=[]
        cam.x=cam.y=0
        zoom(z)
        clearTimeout(saveTimer)
        const s=scene==='detail'||scene==='long'?1/z:1
        if(scene!=='empty'){
          const c=document.createElement('canvas')
          c.width=1920;c.height=1080
          const ctx=c.getContext('2d')
          for(let i=0;i<600;i++){
            ctx.fillStyle='hsl('+i+' 50% 40%)'
            ctx.fillRect(i*37%1920,i*71%1080,100,100)
          }
          state.items.push({id:uid(),image:c.toDataURL(),x:-480*s,y:-270*s,w:1920,h:1080,scale:s/2})
          const points=Array.from({length:501},(_,n)=>[n*2,Math.sin((n-250)*.06)*65])
          for(let i=-40;i<40;i++) state.items.push({id:uid(),points,x:-500*s,y:i*10*s,scale:s,width:2,smooth:65,color:'#ffffff'})
          for(let i=-5;i<5;i++) state.items.push({id:uid(),text:'Text example',color:'#aaaaef',x:-10*s,y:(i*60-22)*s,scale:s})
        }
        render()
        const frame=()=>new Promise(requestAnimationFrame)
        const g=gesture={active:'hand',ptr:1,x:0,y:0,cx:0,cy:0,sky:layers.map(l=>({...l}))}
        const times=[],costs=[]
        let last=await frame()
        for(let i=0;i<74;i++){
          const start=performance.now()
          for(let j=0;j<3;j++)updateGesture({pointerId:1,clientX:Math.sin((i+j/3)*.07)*(scene==='long'?840:280),clientY:Math.cos(i*.05)*80})
          const cost=performance.now()-start
          const now=await frame()
          if(i>=14){times.push(now-last);costs.push(cost)}
          last=now
        }
        updateGesture({pointerId:1,clientX:0,clientY:0},true)
        gesture=null
        const avg=a=>a.reduce((s,n)=>s+n,0)/a.length
        const p95=a=>a.sort((a,b)=>a-b)[Math.floor(a.length*.95)]
        return {fps:Math.round(1000/avg(times)),p95ms:p95(times).toFixed(1),handlerMs:avg(costs).toFixed(2),over20ms:times.filter(t=>t>20).length}
      },{scene,z})
      const memory=await app.evaluate(({app})=>Math.round(app.getAppMetrics().reduce((s,p)=>s+p.memory.workingSetSize,0)/1024))
      console.log(scene,z,metrics,'summed working sets MiB',memory)
    }
  } finally {await app.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
