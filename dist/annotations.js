const paperNotes=(()=>{
 const remote=document.documentElement.hasAttribute('data-annotation-sync')
 const pen=document.createElement('button'),editor=document.createElement('section'),status=document.createElement('div')
 function glyph(path){return '<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75"><path d="'+path+'"/></svg>'}
 pen.id='notePen';pen.title=ui('添加脚注','Add footnote');pen.setAttribute('aria-label',pen.title);pen.hidden=true
 pen.innerHTML=glyph('M6 3.5h12a3.5 3.5 0 0 1 3.5 3.5v7a3.5 3.5 0 0 1-3.5 3.5h-8L4 21v-4.1A3.5 3.5 0 0 1 2.5 14V7A3.5 3.5 0 0 1 6 3.5Z M7.5 8.5h9 M7.5 12.5h5.5')
 editor.id='noteEditor';editor.hidden=true;editor.setAttribute('role','dialog');editor.setAttribute('aria-label',ui('添加脚注','Add footnote'))
 editor.innerHTML='<textarea aria-label="'+ui('脚注内容','Footnote text')+'" placeholder="'+ui('此刻的想法……','Add a thought…')+'" maxlength="2000" rows="3"></textarea><div><small></small><button title="'+ui('取消 (Esc)','Cancel (Esc)')+'" aria-label="'+ui('取消','Cancel')+'">'+glyph('M6 6l12 12M18 6 6 18')+'</button><button title="'+ui('保存 (Enter)','Save (Enter)')+'" aria-label="'+ui('保存脚注','Save footnote')+'">'+glyph('m5 12 4 4L19 6')+'</button></div>'
 status.id='noteStatus';status.hidden=true;status.setAttribute('role','status')
 body.append(pen,editor,status)
 const input=editor.querySelector('textarea'),[cancel,save]=editor.querySelectorAll('button')
 const key=p=>(remote?'paper.footnotes.v1:':'paper.localNotes.v1:')+p
 // Do not replace an unreadable draft or let a single bad record block the index.
 const blocked=new Set()
 function load(p){
  try{
   const raw=localStorage.getItem(key(p))
   if(raw===null){blocked.delete(p);return null}
   const r=JSON.parse(raw)
   if(typeof r?.base==='string'&&Array.isArray(r.ops)&&Number.isSafeInteger(r.done)&&r.done>=0&&r.done<=r.ops.length&&
      r.ops.every(o=>Number.isSafeInteger(o?.at)&&o.at>0&&Number.isSafeInteger(o.k)&&o.k>0&&typeof o.text==='string'&&typeof o.date==='string')){
    blocked.delete(p)
    return r
   }
  }catch{}
  blocked.add(p)
  return null
 }
 const put=(p,v)=>localStorage.setItem(key(p),JSON.stringify(v))
 let selection,writing,timer,frame
 const pending=new Set()
 function say(s){clearTimeout(timer);status.textContent=s;status.hidden=false;timer=setTimeout(()=>status.hidden=true,3200)}
 function today(){const n=new Date();return [n.getFullYear(),n.getMonth()+1,n.getDate()].map(x=>String(x).padStart(2,'0')).join('-')}
 // Range rectangles follow document order regardless of the drag direction.
 function anchorRect(range){
  const rects=Array.from(range.getClientRects()).filter(r=>r.width>.5&&r.height>0)
  const viewport=window.visualViewport,top=viewport?.offsetTop||0
  const bottom=top+(viewport?.height||innerHeight)
  const r=rects.find(r=>r.bottom>top&&r.top<bottom)
  if(!r)return
  const half=Math.min(r.width/2,r.height*.42)
  return {x:r.left+half,top:r.top,bottom:rects.at(-1).bottom}
 }
 function placeNear(el,r){
  const v=window.visualViewport,top=(v?.offsetTop||0)+8,bottom=top+(v?.height||innerHeight)-16
  const left=(v?.offsetLeft||0)+8,right=left+(v?.width||innerWidth)-16
  const w=el.offsetWidth,h=el.offsetHeight,above=r.top-8-h
  const below=r.bottom+8
  const ceiling=Math.max(top,header.getBoundingClientRect().bottom+8)
  // Prefer the first line. If it touches the bar, clear the entire selection.
  const y=above>=ceiling?above:below+h<=bottom?below:above>=top?above:bottom-h
  el.style.left=Math.round(Math.max(left,Math.min(right-w,r.x-w/2)))+'px'
  el.style.top=Math.round(Math.max(top,Math.min(bottom-h,y)))+'px'
 }
 function hide(){
  CSS.highlights?.delete('paper-selection')
  pen.hidden=true;selection=null
  if(!writing)return
  writing=null
  const opacity=getComputedStyle(editor).opacity
  const transform=getComputedStyle(editor).transform
  editor.inert=true
  editor.getAnimations({subtree:true}).forEach(a=>a.cancel())
  if(reduced.matches||Number(opacity)===0){editor.hidden=true;return}
  const fade=editor.animate([{opacity,transform},{opacity:0,transform}],{duration:100,easing:'ease-out'})
  fade.onfinish=()=>{if(!writing)editor.hidden=true}
 }
 let dragging=null
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||e.pointerType==='touch'||writing||!e.target.closest('.prose'))return
  dragging=e.pointerId;pen.hidden=true
 },true)
 window.addEventListener('pointerup',e=>{
  if(dragging!==e.pointerId)return
  dragging=null;schedule()
 },true)
 function resetPointer(){dragging=null;pen.hidden=true}
 window.addEventListener('pointercancel',resetPointer)
 window.addEventListener('blur',resetPointer)
 window.addEventListener('focus',schedule)
 function inspect(){
  if(paperEdit.active||(!remote&&document.documentElement.hasAttribute('data-editable'))){pen.hidden=true;return}
  if(writing||document.activeElement===pen)return
  const entering=pen.hidden
  pen.hidden=true
  if(dragging!==null)return
  const s=getSelection(),root=$('.prose')
  if(!cur||!root||!s.rangeCount||s.isCollapsed||!root.contains(s.anchorNode)||!root.contains(s.focusNode))return
  const range=s.getRangeAt(0),end=range.endContainer
  if(end.nodeType!==3||end.parentElement.closest('a,pre,code,sup,.notes,.wheat-end')||!range.toString().trim())return
  let rect=anchorRect(range)
  if(!rect||rect.bottom<0||rect.top>innerHeight)return
  pen.hidden=false
  // Make room on initial selection only. Never counter-scroll while the reader scrolls.
  const space=Math.max(window.visualViewport?.offsetTop||0,header.offsetHeight)+16+pen.offsetHeight-rect.top
  if(entering&&space>0&&main.scrollTop>0){
   main.scrollTop=Math.max(0,main.scrollTop-Math.ceil(space))
   rect=anchorRect(range)||rect
  }
  selection={range:range.cloneRange(),doc:cur,rect}
  placeNear(pen,rect)
  if(entering)reveal(pen,0,0,false,120)
 }
 function schedule(){
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{
   if(!writing)return inspect()
   const r=anchorRect(writing.range)
   if(r){writing.rect=r;placeNear(editor,r)}
  })
 }
 document.addEventListener('selectionchange',schedule)
 main.addEventListener('scroll',schedule)
 window.addEventListener('resize',schedule)
 window.visualViewport?.addEventListener('resize',schedule)
 window.visualViewport?.addEventListener('scroll',schedule)
 pen.onpointerdown=e=>e.preventDefault()
 // Match the rendered prefix, so repeated phrases never default to their first occurrence.
 function locate(range,d){
  const prefix=document.createRange();prefix.selectNodeContents($('.prose'));prefix.setEnd(range.endContainer,range.endOffset)
  // Search-only URLs and failed-image labels are not part of the Markdown.
  function proseText(fragment){
   fragment.querySelectorAll('.notes,.matched-url,.photo-error').forEach(el=>el.remove())
   return fragment.textContent
  }
  const left=proseText(prefix.cloneContents()).trimEnd(),last=left.slice(-1)
  if(!last)return
  // The parsed body is a trimmed suffix, even if it also occurs in the heading.
  const bodyStart=d.md.trimEnd().length-d.body.length,probe=document.createElement('div')
  if(bodyStart<0||!d.md.startsWith(d.body,bodyStart))return
  // Inserting a reference changes all later labels in the probe.
  // Compare stable targets instead, keeping repeated citations distinct.
  function stableText(root){
   root.querySelectorAll('sup a[id^="ref-"]').forEach(a=>a.textContent='['+a.id+']')
   return proseText(root)
  }
  const wanted=stableText($('.prose').cloneNode(true))
  let k=1
  for(const m of d.md.matchAll(/\[\^(\d+)\]/g))k=Math.max(k,Number(m[1])+1)
  const ref='[^'+k+']'
  // Try the same occurrence first. Every candidate must still pass both
  // the full rendered-prefix and whole-body comparisons below.
  const candidates=[]
  for(let pos=d.body.indexOf(last);pos>=0;pos=d.body.indexOf(last,pos+1))candidates.push(pos+1)
  let rank=-1
  for(let i=0;i<left.length;i++)if(left[i]===last)rank++
  if(rank>0&&rank<candidates.length)[candidates[0],candidates[rank]]=[candidates[rank],candidates[0]]
  for(const at of candidates){
   if(at>7&&/^[一-龥]{6}$/.test(d.body.slice(at-6,at))&&!left.endsWith(d.body.slice(at-6,at)))continue
   probe.innerHTML=renderBody(d.body.slice(0,at)+ref+d.body.slice(at)+'\n\n'+ref+': x')
   probe.querySelector('.notes')?.remove()
   const sup=probe.querySelector('#ref-'+k+'-1')?.parentElement
   if(!sup||sup.closest('a,code,pre'))continue
   const before=document.createRange();before.selectNodeContents(probe);before.setEndBefore(sup)
   if(before.toString()!==left)continue
   sup.remove()
   if(stableText(probe)===wanted)return {at:bodyStart+at,k}
  }
 }
 pen.onclick=()=>{
  if(!selection||selection.doc.path!==cur?.path||selection.doc.md!==cur.md)return hide()
  if(cur.noteConflict){hide();say(ui('请先核对本机脚注和新原文','Review local notes against the updated entry first'));return}
  const loc=locate(selection.range,cur)
  if(!loc){hide();say(ui('请将选区末尾放在普通正文中','End the selection in plain text'));return}
  dismissPanel();hideNote()
  writing={...selection,...loc,base:cur.md,date:today()}
  if(!reduced.matches){
   const ghost=pen.cloneNode(true)
   ghost.removeAttribute('id');ghost.className='notePenFade';ghost.inert=true
   ghost.setAttribute('aria-hidden','true')
   body.append(ghost)
   ghost.animate([{opacity:getComputedStyle(pen).opacity},{opacity:0}],{duration:80,easing:'ease-out'}).onfinish=()=>ghost.remove()
  }
  if(CSS.highlights&&window.Highlight)CSS.highlights.set('paper-selection',new Highlight(writing.range))
  editor.getAnimations({subtree:true}).forEach(a=>a.cancel())
  pen.hidden=true;editor.hidden=false;editor.inert=false
  editor.querySelector('small').textContent=writing.date.replaceAll('-','/')+ui(' 又记',' · Note')
  input.value='';save.disabled=true;input.focus({preventScroll:true});placeNear(editor,writing.rect)
  if(reduced.matches)return
  const easing='cubic-bezier(.22,1,.36,1)'
  editor.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],
    {duration:160,delay:30,easing,fill:'backwards'})
  editor.querySelector('div').animate([{opacity:0},{opacity:1}],
    {duration:110,delay:80,easing,fill:'backwards'})
 }
 input.oninput=()=>save.disabled=!input.value.trim()
 editor.onkeydown=e=>{
  e.stopPropagation()
  if(e.isComposing||e.keyCode===229)return
  if(e.key==='Escape'){e.preventDefault();cancel.click()}
  if(e.key==='Enter'&&!e.shiftKey&&e.target===input){e.preventDefault();if(!e.repeat)save.click()}
 }
 cancel.onclick=()=>{
  hide();getSelection().removeAllRanges()
  main.setAttribute('tabindex','-1');main.focus({preventScroll:true})
 }
 document.addEventListener('pointerdown',e=>{
  if(writing&&!editor.contains(e.target)&&!input.value.trim())hide()
 })
 document.addEventListener('keydown',e=>{if(!pen.hidden&&e.key==='Escape'){e.stopImmediatePropagation();hide();getSelection().removeAllRanges()}},true)
 function apply(base,op){
  const ref='[^'+op.k+']'
  return base.slice(0,op.at)+ref+base.slice(op.at)+'\n\n'+ref+': '+notePrefix(op)+op.text.replaceAll('\n','\n    ')+'\n'
 }
 function notePrefix(op){
  // Keep earlier journal operations byte-identical for offline replay and retries.
  return op.format==='en'?op.date+' · ':op.format==='youji'?op.date.replaceAll('-','/')+' 又记：':op.date+'　'
 }
 function materialize(r){return r.ops.reduce(apply,r.base)}
 function restore(x){
  if(!remote&&document.documentElement.hasAttribute('data-editable'))return x
  const r=load(x.path)
  if(!r)return x
  let v=r.base,found=v===x.md
  for(const op of r.ops){v=apply(v,op);found=found||v===x.md}
  if(!found){
   if(r.done===r.ops.length){localStorage.removeItem(key(x.path));return x}
   return {...x,noteConflict:true}
  }
  return {...x,md:v}
 }
 save.onclick=()=>{
  if(!writing||!input.value.trim())return
  const {base,at,k,date}=writing,path=writing.doc.path
  const doc=cur
  const r=load(path)||{base,ops:[],done:0}
  if(blocked.has(path)){say(ui('无法读取本机脚注，请保留草稿','Cannot read local notes. Keep your draft.'));return}
  if(doc?.path!==path||doc.md!==base||doc.noteConflict||materialize(r)!==base){say(ui('原文有变化，请复制草稿后重新选择','Entry changed. Copy your draft and select again.'));return}
  const op={at,k,date,format:english&&!remote?'en':'youji',text:input.value.trim().replace(/\[\^/g,'\\[^')}
  r.ops.push(op)
  try{put(path,r)}catch{say(ui('本机存储失败，请保留草稿','Local save failed. Keep your draft.'));return}
  const y=main.scrollTop,refTop=writing.range.getClientRects()[writing.range.getClientRects().length-1]?.top??writing.rect.top
  hide();getSelection().removeAllRanges()
  const updated=parse({...doc,md:apply(base,op)},doc.i)
  docs[docs.indexOf(doc)]=updated
  savePos();read(updated,true)
  const sup=document.getElementById('ref-'+k+'-1')
  if(sup){
   const a=sup.getBoundingClientRect()
   const delta=Math.abs(a.top-refTop)>32?a.top-refTop:0
   main.scrollTop=y+delta
   motion(sup,[{opacity:.25},{opacity:1}],180)
  }
  if(remote)flush(path)
 }
 function state(r,op,p){return pending.has(p)?'busy':r.error||'local'}
 const labels={busy:ui('同步中','Syncing'),local:ui('仅本机','Local only'),connect:ui('仅本机，连接 GitHub','Local only · Connect GitHub'),conflict:ui('原文有变化，复制脚注','Source changed · Copy notes'),retry:ui('同步失败，重试','Sync failed · Retry')}
 function badge(p,s){
  const b=document.createElement(s==='busy'?'span':'button');b.className='noteState';b.textContent=labels[s]
  if(!remote&&s==='local'){b.onclick=()=>copyDraft(p);b.title=ui('复制本机脚注','Copy local notes');return b}
  if(s==='busy'){b.setAttribute('role','status');return b}
  b.onclick=e=>{e.stopPropagation();if(s==='connect'){sessionStorage.paperNoteRoute=location.hash;location.assign('/connect')}else if(s==='conflict')copyDraft(p);else flush(p)}
  return b
 }
 async function copyDraft(p){
  try{await navigator.clipboard.writeText(load(p).ops.slice(load(p).done).map(o=>notePrefix(o)+o.text).join('\n'));say(ui('本机脚注已复制','Local notes copied'))}catch{say(ui('复制失败，请允许剪贴板访问','Copy failed. Allow clipboard access.'))}
 }
 function attach(d){
  if(writing&&(writing.doc.path!==d.path||writing.base!==d.md)){if(input.value.trim())say(ui('请先保存或复制草稿','Save or copy your draft first'));else hide()}
  const r=load(d.path)
  if(!r)return
  if(d.noteConflict){if(r.done<r.ops.length){const b=badge(d.path,'conflict');b.textContent=ui('原文有变化，复制本机脚注','Entry changed · Copy local notes');$('.meta').append(b)}return}
  for(const [i,op] of r.ops.entries()){
   const link=document.getElementById('ref-'+op.k+'-1'),li=document.getElementById('note-'+op.k)
   if(!link||!li)continue
   li.querySelector('.noteState')?.remove()
   if(i<r.done){
    if(link.dataset.sync){
     link.dataset.sync='done'
     const clear=()=>delete link.dataset.sync
     if(reduced.matches)clear();else setTimeout(clear,190)
    }
    link.setAttribute('aria-label',ui('脚注 ','Footnote ')+link.dataset.noteNumber)
    continue
   }
   const s=state(r,op,d.path)
   link.dataset.sync=s;link.setAttribute('aria-label',ui('脚注 ','Footnote ')+link.dataset.noteNumber+ui('，',', ')+labels[s])
   li.append(badge(d.path,s))
  }
 }
 function preview(link,n){
  n.querySelectorAll('.noteState').forEach(el=>el.remove())
  if(link.dataset.sync&&link.dataset.sync!=='done')n.append(badge(cur.path,link.dataset.sync))
 }
 function refresh(p){if(cur?.path===p){attach(cur);if(noteLink&&!note.hidden)window.preview(noteLink)}}
 async function flush(p){
  if(!remote||pending.has(p))return
  pending.add(p);refresh(p)
  try{
   for(;;){
    const r=load(p)
    if(!r||r.done>=r.ops.length)break
    const base=r.ops.slice(0,r.done).reduce(apply,r.base),op=r.ops[r.done]
    let error='retry'
    try{
     const res=await fetch('/api/annotate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({path:p,base,op}),signal:AbortSignal.timeout(15000)})
     if(res.status===401)error='connect'
     else if(res.status===409)error='conflict'
     else if(res.ok&&(await res.json()).commit)error=''
    }catch{}
    const latest=load(p)
    if(!latest||latest.done!==r.done||JSON.stringify(latest.ops[r.done])!==JSON.stringify(op))break
    if(error){latest.error=error;put(p,latest);say(error==='connect'?ui('脚注仅存本机，可在脚注处连接 GitHub','Local only. Connect GitHub from the footnote.'):labels[error]);break}
    latest.done++;delete latest.error;put(p,latest)
   }
  }finally{pending.delete(p);refresh(p)}
 }
 function resume(){
  let keys
  try{keys=Object.keys(localStorage)}catch{return}
  for(const k of keys){
   if(!k?.startsWith(key('')))continue
   const p=k.slice(key('').length),r=load(p)
   if(r&&r.done<r.ops.length&&r.error!=='conflict'&&(r.error!=='connect'||location.search==='?connected'))flush(p)
  }
  if(location.search==='?connected'){
   const back=sessionStorage.paperNoteRoute||location.hash
   sessionStorage.removeItem('paperNoteRoute')
   history.replaceState(null,'','/'+back)
  }
 }
 if(remote)window.addEventListener('online',resume)
 if(remote)window.addEventListener('DOMContentLoaded',resume)
 function canEdit(p){
  const r=load(p)
  if(!remote)return true
  if(writing||pending.has(p)||blocked.has(p)||(r&&r.done<r.ops.length)){
   say(ui('请先完成脚注编辑与同步','Finish and sync your notes first'));return false
  }
  hide();return true
 }
 return {attach,restore,preview,say,canEdit,get writing(){return !!writing}}
})()
