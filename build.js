const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {Resvg}=require('@resvg/resvg-js')
const {NtExecutable,NtExecutableResource,Resource,Data}=require('resedit')
const {version}=require('./package.json')
if(process.platform!=='win32') throw Error('Run the Windows build on Windows')

// Resolving Electron installs the matching runtime on first use after npm ci.
const runtime=require('electron')
const zip=process.argv.includes('--zip')
const dist=path.resolve('dist')
fs.mkdirSync(dist,{recursive:true})
// Only ever archive a fresh staging directory, never a user's existing build.
const root=zip?fs.mkdtempSync(path.join(dist,'package-')):dist
const out=path.join(root,'Starling')
const app=path.join(out,'resources/app')
fs.cpSync(path.dirname(runtime),out,{recursive:true,filter:src=>src!==runtime})
fs.mkdirSync(app,{recursive:true})

function brand(){
  const svg=fs.readFileSync('starling.svg')
  const icons=[16,20,24,32,40,48,64,96,128,256].map(size=>{
    const png=new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng()
    if(size===256) fs.writeFileSync(path.join(app,'starling.png'),png)
    return Data.RawIconItem.from(png,size,size,32)
  })
  // The customized executable is unsigned. Never modify the installed runtime.
  const exe=NtExecutable.from(fs.readFileSync(runtime),{ignoreCert:true})
  const res=NtExecutableResource.from(exe)
  for(const group of Resource.IconGroupEntry.fromEntries(res.entries)){
    Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,icons)
  }
  for(const info of Resource.VersionInfo.fromEntries(res.entries)){
    info.setFileVersion(version)
    info.setProductVersion(version)
    for(const lang of info.getAllLanguagesForStringValues()){
      info.setStringValues(lang,{FileDescription:'Starling',ProductName:'Starling',
        CompanyName:'Starling contributors',InternalName:'Starling',OriginalFilename:'Starling.exe',
        LegalCopyright:'Copyright 2026 Starling contributors'})
    }
    info.outputToResourceEntries(res.entries)
  }
  res.outputResource(exe)
  fs.writeFileSync(path.join(out,'Starling.exe'),Buffer.from(exe.generate()))
}
brand()
function include(file) {
  const dst=path.join(app,file)
  fs.mkdirSync(path.dirname(dst),{recursive:true})
  fs.copyFileSync(file,dst)
}
for(const file of ['LICENSE','media.js','extras.js','files.js','viewer.mjs','app.js','style.css','package.json','index.html','main.js','books.js','clipboard.js','library.js','preload.js']) include(file)
for(const pkg of ['lucide-static','@fontsource/caveat','@fontsource-variable/inter']) include('node_modules/'+pkg+'/LICENSE')
for(const [file] of fs.readFileSync('style.css','utf8').matchAll(/node_modules\/[^)]+\.woff2/g)) include(file)
for(const name of ['pdfjs-dist','three','highlight.js']){
  const root='node_modules/'+name+'/'
  const parts=name==='pdfjs-dist'?['build/pdf.mjs','build/pdf.worker.mjs','cmaps','standard_fonts','wasm']:name==='three'?['build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/loaders/OBJLoader.js','examples/jsm/loaders/STLLoader.js','examples/jsm/utils/BufferGeometryUtils.js']:['lib','package.json']
  for(const part of [...parts,'LICENSE']) fs.cpSync(root+part,path.join(app,root+part),{recursive:true})
}
const icons=new Set(['sliders-horizontal','camera','pause','bookmark-plus','file'])
for(const [,name] of fs.readFileSync('index.html','utf8').matchAll(/data-icon="([^"]+)"/g)) icons.add(name)
for(const name of icons) include('node_modules/lucide-static/icons/'+name+'.svg')
require('./sources')(out)
console.log('Built',out)
if(zip){
  const archive=path.join(dist,'Starling-Windows-'+process.arch+'.zip')
  execFileSync('tar.exe',['-a','-cf',archive,'-C',root,'Starling'],{stdio:'inherit'})
  fs.rmSync(root,{recursive:true})
  console.log('Packaged',archive)
}
