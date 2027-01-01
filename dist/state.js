// Server state is per signed-in reader. Display settings stay on this device.
const readingSync=(()=>{
 const enabled=document.documentElement.hasAttribute('data-reading-sync')
 const prefix='paperPending:', pending=new Map(), records=new Map()
 let cursor=0,busy=false,timer,warned=false,dirty=false
 const key=x=>x.kind+':'+x.path
 function schedule(ms=500){clearTimeout(timer);timer=setTimeout(()=>exchange(),ms)}
 function valid(item){
  if(!item||typeof item.path!=='string'||item.path.length>512||item.path.includes('../')||!/^(entries|notes|memos)\/.+\.md$/.test(item.path))return false
  const {kind,value,stamp}=item
  if(!Number.isSafeInteger(stamp)||stamp<1)return false
  if(kind==='star')return typeof value==='boolean'
  if(kind==='read')return value===true
  return kind==='pos'&&(value===null||(Array.isArray(value)&&value.length===3&&Number.isSafeInteger(value[0])&&value[0]>=0&&Number.isFinite(value[1])&&Math.abs(value[1])<=1000&&typeof value[2]==='string'&&value[2].length<=96))
 }
 function queue(kind,path,value,stamp=Date.now()){
  if(!enabled)return
  const item={kind,path,value,stamp},k=key(item)
  if(!valid(item)||(pending.get(k)?.stamp||0)>stamp)return
  pending.set(k,item)
  store(prefix+k,JSON.stringify(item))
  schedule()
 }
 function collect(){
  let keys
  try{keys=Object.keys(localStorage)}catch{return}
  for(const k of keys)if(k.startsWith(prefix)){
   const item=loadJSON(k)
   if(valid(item)&&prefix+key(item)===k&&item.stamp>=(pending.get(key(item))?.stamp||0))pending.set(key(item),item)
  }
 }
 if(enabled)collect()
 if(enabled&&!stored('paperMigratedV1')){
  const times=readTimes()
  recent.forEach((p,i)=>{if(!times[p])times[p]=recent.length-i})
  for(const [path,time] of Object.entries(times))queue('read',path,true,time)
  stars.forEach((path,i)=>queue('star',path,true,stars.length-i))
  for(const [path,p] of Object.entries(saved))if(Array.isArray(p)&&p.length>=2)
   queue('pos',path,[p[0],p[1],String(p[2]||'').slice(0,96)],1)
  if(!volatileState.size)store('paperMigratedV1','1')
 }
 function applyRemote(){
  const all=new Map(records)
  for(const [k,item] of pending)if((all.get(k)?.stamp||0)<=item.stamp)all.set(k,item)
  const times=readTimes()
  for(const {kind,path,value,stamp} of all.values()){
   if(kind==='star'){
    const local=loadJSON(prefix+'star:'+path)
    if(valid(local)&&local.stamp>stamp)continue
    const next=value?String(stamp):'0'
    if(stored(starPrefix+path)!==next)store(starPrefix+path,next)
   }
   if(kind==='read')times[path]=stamp
   if(kind==='pos'){if(value)saved[path]=value;else delete saved[path]}
  }
  refreshStars()
  recent=Object.keys(times).sort((a,b)=>times[b]-times[a]).slice(0,100)
  store('paperReadTimes',JSON.stringify(times))
  store('paperRecent',JSON.stringify(recent))
  store('readerPositions',JSON.stringify(saved))
  if(cur&&box.open&&box.dataset.panel==='recent'){
   const y=box.scrollTop
   dialog(ui('历史','History'),rows(lookup(recent)))
   box.scrollTop=y
  }
 }
 async function exchange(){
  if(!enabled||busy)return
  busy=true
  try{
   collect()
   let more=true,changed=false
   while(more||pending.size){
    const batch=Array.from(pending.values()).slice(0,24)
    const options=batch.length?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(batch),keepalive:true}:{}
    const res=await fetch('/api/reading?since='+cursor,{...options,cache:'no-store',signal:AbortSignal.timeout(9000)})
    if(!res.ok)throw Error()
    const rows=await res.json()
    for(const x of rows){records.set(key(x),x);cursor=x.id}
    more=rows.length===200
    changed||=!!(rows.length||batch.length)
    for(const x of batch){
     const k=key(x)
     if(pending.get(k)===x)pending.delete(k)
     if(stored(prefix+k)===JSON.stringify(x)){
      volatileState.delete(prefix+k)
      try{localStorage.removeItem(prefix+k)}catch{}
     }
    }
   }
   if(changed){
    // Do not flush an old screen position back when a background tab closes.
    if(cur&&!pending.has('pos:'+cur.path)&&records.has('pos:'+cur.path)&&document.hidden)dirty=false
    applyRemote()
   }
   warned=false
  }catch{
   if(!warned&&pending.size)paperNotes.say(ui('阅读记录暂存本机，稍后自动同步','Reading history saved locally. Will retry sync.'))
   warned=true
  }finally{busy=false}
 }
 // Only deliberate scrolling creates a position update. Restoring a page or
 // closing an untouched tab must not erase a newer position from another device.
 let lastInput=0
 for(const type of ['wheel','touchmove','pointerdown','pointermove'])main.addEventListener(type,e=>{
  if(type==='pointermove'&&(!e.buttons||e.target!==main))return
  if(type==='pointerdown'&&e.target!==main)return
  lastInput=Date.now();dirty=true
 },{passive:true})
 main.addEventListener('scroll',()=>{if(Date.now()-lastInput<1200)dirty=true},{passive:true})
 document.addEventListener('keydown',e=>{
  if(['PageDown','PageUp','Home','End','ArrowDown','ArrowUp',' '].includes(e.key)&&!e.target.closest('input,textarea,select,dialog'))dirty=true
 })
 if(!enabled)return {enabled,queue,reset(){dirty=false;lastInput=0},moved(){return dirty}}
 window.addEventListener('online',exchange)
 window.addEventListener('pagehide',()=>{if(pending.size)exchange()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden||pending.size)exchange()})
 setInterval(()=>{if(!document.hidden)exchange()},30000)
 return {enabled,queue,exchange,reset(){dirty=false;lastInput=0},moved(){return dirty}}
})()
