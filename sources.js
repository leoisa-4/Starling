// Make a source kit for the unmodified DLL from the official Electron Windows ZIP.
// Use bare repositories to retain symlinks, case and line endings on Windows.
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
function sourceDigest(file){
  // Gitiles rewrites the tar header timestamps on each download.
  const hash=createHash('sha256')
  for(const flag of ['-tf','-xOf']){
    hash.update(execFileSync('tar.exe',[flag,file],{maxBuffer:64*1024*1024}))
  }
  return hash.digest('hex')
}
const assert=require('node:assert/strict')
const sha256=data=>createHash('sha256').update(data).digest('hex')
const chromium='1a2e4e6fe632976b81792a677a258fff32de7c05'
const electron='f4c7a2e95cba2370c7d97757f201bc685cee1d43'
const ffmpeg='9db86ce5b5b454dfc96c435f9f0723012980c37f'
const cache=path.resolve('dist/source-inputs')

function checkout(name,url,revision){
  const dir=path.join(cache,name+'.git')
  if(!fs.existsSync(dir)) execFileSync('git',['init','--bare',dir])
  const git=(...args)=>execFileSync('git',['-C',dir,'-c','core.autocrlf=false',...args],{maxBuffer:32*1024*1024})
  if(!fs.existsSync(path.join(dir,'FETCH_HEAD'))||
      !fs.readFileSync(path.join(dir,'FETCH_HEAD'),'utf8').startsWith(revision)){
    git('fetch','--no-tags','--depth=1',url,revision)
  }
  assert.equal(git('rev-parse','FETCH_HEAD').toString().trim(),revision)
  return git
}

function archive(out,name,source,hash){
  const file=path.join(cache,name+'.tar.gz')
  if(!fs.existsSync(file)){
    execFileSync('curl.exe',['--fail','--silent','--show-error','--location','--retry','3',
      'https://chromium.googlesource.com/'+source,'--output',file+'.part'])
    fs.renameSync(file+'.part',file)
  }
  assert.equal(sourceDigest(file),hash,name+' source mismatch')
  fs.copyFileSync(file,path.join(out,name+'.tar.gz'))
}

module.exports=function includeSources(root){
  assert.equal(fs.readFileSync(path.join(root,'version'),'utf8').trim(),'45.7.0')
  assert.equal(sha256(fs.readFileSync(path.join(root,'ffmpeg.dll'))),
    '4dd4b5d353bd7e9e52b3f8fb14e5e3b3bf3671f24b5f1481cd2c784e4dc300c9','Review FFmpeg sources before changing runtime')
  const out=path.resolve(root,'Sources')
  fs.mkdirSync(out,{recursive:true})
  fs.mkdirSync(cache,{recursive:true})
  const e=checkout('electron','https://github.com/electron/electron.git',electron)
  const f=checkout('ffmpeg','https://chromium.googlesource.com/chromium/third_party/ffmpeg.git',ffmpeg)
  e('archive','--format=tar.gz','--output='+path.join(out,'electron-build.tar.gz'),electron,
    'LICENSE','DEPS','BUILD.gn','build','patches','script','docs/development')
  const patches=e('show',electron+':patches/ffmpeg/.patches').toString().trim().split(/\r?\n/)
  f('read-tree',ffmpeg)
  for(const name of patches){
    const patch=e('show',electron+':patches/ffmpeg/'+name)
    execFileSync('git',['-C',path.join(cache,'ffmpeg.git'),'-c','core.autocrlf=false','apply','--cached','-'],{input:patch})
  }
  const tree=f('write-tree').toString().trim()
  assert.equal(tree,'3e26900e9b80e2bd58d37dc8cd36d5e83c4c8416')
  fs.copyFileSync('Chromium-LICENSE',path.join(out,'Chromium-LICENSE'))
  const config=f('show',tree+':chromium/config/Chrome/win/x64/config.h').toString()
  for(const flag of ['GPL','NONFREE','VERSION3']) assert.ok(config.includes('#define CONFIG_'+flag+' 0'))
  f('archive','--format=tar.gz','--output='+path.join(out,'ffmpeg.tar.gz'),tree)
  fs.writeFileSync(path.join(out,'changes.diff'),f('diff','--binary',ffmpeg,tree))
  fs.writeFileSync(path.join(root,'COPYING.LGPLv2.1'),f('show',tree+':COPYING.LGPLv2.1'))
  const src='chromium/src/+archive/'+chromium+'/'
  archive(out,'opus',src+'third_party/opus.tar.gz','d31fca8a675d3b4bd385eb92188c5f0782a4fdfd2088b9696774cd42fa46c024')
  archive(out,'build',src+'build.tar.gz','a17254e8c7ada2998d01e0595801b9cc5326524f46903a37bd162436822d74f3')
  archive(out,'nasm','chromium/deps/nasm/+archive/525a09a813be0f75b646ee93fc2a31c27b87d722.tar.gz',
    '3752683ad49e9e5993ccc189e948956c65b6bf93bb7a3d98e894cdf8af5f8418')
  fs.copyFileSync('FFMPEG-BUILD.md',path.join(out,'README.md'))
  fs.copyFileSync('THIRD_PARTY_NOTICES.md',path.join(root,'THIRD_PARTY_NOTICES.md'))
  for(const file of ['LICENSE','LICENSES.chromium.html','resources/app/LICENSE',
      ...['@fontsource/caveat','@fontsource-variable/inter','lucide-static'].map(pkg=>'resources/app/node_modules/'+pkg+'/LICENSE')]){
    assert.ok(fs.statSync(path.join(root,file)).size>0)
  }
}
