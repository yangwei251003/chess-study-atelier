// Both files belong to one immutable upstream release. A partial cache is safe to retry.
const files = [
  ['stockfish-19-lite-single.js','ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a','text/javascript',28230],
  ['stockfish-19-lite-single.wasm','ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de','application/wasm',1845971]
]
const cacheName='atelier-stockfish-19.0.1-single-v1'
const followers=new Set()
let loading, live, lastStatus='', generation=0

function notify(message) {
  lastStatus=message
  followers.forEach(fn=>{try { fn(message) } catch { /* Rendering must not abort a search. */ }})
}
function hex(buffer) {
  return Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('')
}
async function getAsset([name,digest,mime,size], report) {
  const base=new URL(import.meta.env.BASE_URL || './',document.baseURI)
  const url=new URL('engine/sf19/'+name,base).href
  let cache
  try { cache=await caches.open(cacheName) } catch { /* Private browsing and low quotas. */ }
  const expected=btoa(digest.match(/../g).map(v=>String.fromCharCode(parseInt(v,16))).join(''))
  async function valid(bytes) {
    if(bytes.byteLength!==size) return false
    return !globalThis.crypto?.subtle || hex(await crypto.subtle.digest('SHA-256',bytes))===digest
  }
  const cached=await cache?.match(url)
  if(cached && globalThis.crypto?.subtle) {
    const bytes=await cached.arrayBuffer()
    if(await valid(bytes)){report(size);return new Blob([bytes],{type:mime})}
    await cache.delete(url)
  }
  for(let attempt=0;attempt<2;attempt++) {
    const controller=new AbortController()
    let timer
    const track=()=>{ clearTimeout(timer);timer=setTimeout(()=>controller.abort(),35000) }
    try {
      track()
      const query=attempt?'?verify='+digest.slice(0,12):''
      const response=await fetch(url+query,{signal:controller.signal,cache:attempt?'reload':'default',integrity:'sha256-'+expected,credentials:'same-origin'})
      if(!response.ok) throw Error('HTTP '+response.status)
      const bytes=new Uint8Array(size)
      let offset=0
      if(response.body) {
        const reader=response.body.getReader()
        for(;;) {
          const {value,done}=await reader.read()
          if(done)break
          track();if(offset+value.length>size)throw Error('文件过长')
          bytes.set(value,offset);offset+=value.length;report(offset)
        }
      } else {
        const buffer=new Uint8Array(await response.arrayBuffer())
        bytes.set(buffer);offset=buffer.length;report(offset)
      }
      if(offset!==size || !await valid(bytes))throw Error('文件校验失败')
      const blob=new Blob([bytes],{type:mime})
      try {await cache?.put(url,new Response(blob,{headers:{'Content-Type':mime}}))} catch { /* Storage pressure only affects the next load. */ }
      return blob
    } catch(error) {
      controller.abort()
      if(attempt===1)throw Error('本机引擎文件未能加载，请联网后重试。'+error.message)
      report(0)
    } finally {clearTimeout(timer)}
  }
}

class EngineChannel {
  constructor(worker,urls) {
    this.worker=worker;this.urls=urls;this.dead=false
    worker.onmessage=({data})=>{
      if(typeof data==='string')this.receiver?.(data)
    }
    worker.onerror=()=>this.close(Error('Stockfish 工作线程异常，请重试'))
  }
  send(command){if(this.dead)throw Error('工作线程已结束');this.worker.postMessage(command)}
  wait(command,predicate,timeout) {
    return new Promise((resolve,reject)=>{
      const finish=(value,err)=>{
        clearTimeout(timer);this.receiver=this.failed=undefined
        if(err)reject(err);else resolve(value)
      }
      const timer=setTimeout(()=>this.close(Error('引擎未响应')),timeout)
      this.receiver=value=>{if(predicate(value))finish(value)}
      this.failed=err=>finish(undefined,err)
      try {this.send(command)}catch(e){finish(undefined,e)}
    })
  }
  close(error) {
    if(this.dead)return
    this.dead=true
    this.worker.terminate();this.urls.forEach(url=>URL.revokeObjectURL(url))
    if(live===this){live=undefined;loading=undefined}
    this.failed?.(error)
  }
}

async function launch(token) {
  notify('准备本机 Stockfish 19 Lite')
  const sizes=[0,0],total=files.reduce((n,f)=>n+f[3],0)
  let percent=-1
  const blobs=await Promise.all(files.map((file,i)=>getAsset(file,n=>{
    sizes[i]=n
    const next=Math.floor(100*(sizes[0]+sizes[1])/total)
    if(next!==percent){percent=next;notify('准备本机引擎 '+next+'%')}
  })))
  const urls=blobs.map(blob=>URL.createObjectURL(blob))
  let engine
  try {
    const worker=new Worker(urls[0]+'#'+encodeURIComponent(urls[1]),{name:'Stockfish 19 Lite'})
    engine=new EngineChannel(worker,urls)
    await engine.wait('uci',s=>s==='uciok',18000)
    engine.send('setoption name Hash value 16')
    await engine.wait('isready',s=>s==='readyok',10000)
    if(token!==generation)throw Error('引擎已关闭')
    live=engine;notify('本机引擎就绪');return engine
  } catch(error) {
    if(engine)engine.close(error);else urls.forEach(url=>URL.revokeObjectURL(url))
    throw error
  }
}
export function borrowEngine() {
  if(live && !live.dead)return Promise.resolve(live)
  if(!loading) {
    const token=++generation
    loading=launch(token).catch(error=>{
      if(generation===token){loading=undefined;notify(error.message)}
      throw error
    })
  }
  return loading
}
export const isEngineReady=()=>Boolean(live && !live.dead)
export function warmEngine(onStatus) {
  const stop=subscribe(onStatus)
  return borrowEngine().then(()=>true,()=>false).finally(stop)
}
export function subscribe(fn) {
  if(typeof fn!=='function')return ()=>{}
  followers.add(fn);if(lastStatus)fn(lastStatus)
  return ()=>followers.delete(fn)
}
export function releaseEngine() {
  generation++;live?.close(Error('引擎已关闭'));loading=undefined;live=undefined
}
