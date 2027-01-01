// The source is kept separately from the rendered DOM. Only touched blocks are patched.
const paperEdit=(()=>{
 const {contentRepo:repo,editable}=document.documentElement.dataset
 const enabled=editable!==undefined
 icons.Pencil='<path d="m15 5 4 4M20.6 7.4a2.83 2.83 0 0 0-4-4L4.2 15.8l-1.5 5.5 5.5-1.5Z"/>'
 icons.GitHub='<path d="M9 22v-3.2a4.3 4.3 0 0 1 1-3.2c-3.4-.4-7-1.6-7-7A5.5 5.5 0 0 1 4.5 5a5.2 5.2 0 0 1 .15-3.6S5.85 1 8.7 2.8a13 13 0 0 1 6.6 0c2.85-1.8 4.05-1.4 4.05-1.4A5.2 5.2 0 0 1 19.5 5 5.5 5.5 0 0 1 21 8.6c0 5.4-3.6 6.6-7 7a4.3 4.3 0 0 1 1 3.2V22M9 19c-6 2-5-3-8-3"/>'
 let session=null,generation=0,timer
 const key=p=>'paper.edit.v1:'+p
 function tools(d){
  let link=''
  if(/^[\w.-]+\/[\w.-]+$/.test(repo||'')){
   const path=d.path.split('/').map(encodeURIComponent).join('/')
   link='<a class="icon original" data-shortcut="original" target="_blank" rel="noopener noreferrer" aria-label="'+ui('查看原文','View source')+'" href="https://github.com/'+repo+'/blob/main/'+esc(path)+'">'+svg('GitHub')+'</a>'
  }
  const middle='<span id="readingContext" hidden></span><div class="spacer"></div>'
  let notice=''
  if(enabled)try{if(sessionStorage.getItem(key(d.path)))notice=ui('有草稿','Draft')}catch{}
  const edit='<span id="editState" role="status">'+notice+'</span><button class="icon" data-act="edit" aria-label="'+ui('编辑正文','Edit text')+'">'+svg('Pencil')+'</button>'
  return link+middle+(enabled?edit:'')
 }
 function refresh(){
  if(!header.isConnected||!window.document)return
  const center=$('#readingContext'),meta=$('article .meta')
  if(!center||!meta||!cur)return
  const show=!session&&(drawer||body.classList.contains('hide'))&&main.scrollTop>0&&
    meta.getBoundingClientRect().bottom<=main.getBoundingClientRect().top+header.offsetHeight
  if(show){
   const value=cur.tab?cur.title:displayDate(cur)
   if(center.textContent!==value)center.textContent=value
  }
  center.hidden=!show
 }
 main.addEventListener('scroll',refresh,{passive:true})
 new ResizeObserver(refresh).observe(main)
 new MutationObserver(refresh).observe(body,{attributes:true,attributeFilter:['class']})
 function message(text,transient=false){
  clearTimeout(timer)
  const state=$('#editState')
  state.textContent=text
  if(transient)timer=setTimeout(()=>state.textContent='',2600)
 }
 function paint(){
  const b=$('header [data-act=edit]'),cancel=$('.editCancel')
  const {busy,next,original,error}=session,dirty=next!==original
  cancel.hidden=!dirty
  cancel.disabled=busy
  const label=busy?ui('保存中','Saving'):!dirty?ui('完成','Done'):error?ui('重试','Retry'):ui('保存','Save')
  if(b.textContent===label)return
  b.textContent=label
  b.setAttribute('aria-label',label===ui('保存','Save')?ui('保存并退出编辑','Save and close'):label===ui('完成','Done')?ui('完成编辑','Finish editing'):label)
  b.disabled=busy
  b.dataset.tip=busy?'':shortcutLabel('Enter')
  if(busy)b.removeAttribute('aria-keyshortcuts')
  else b.setAttribute('aria-keyshortcuts',shortcutAria('Enter'))
 }
 const leave=$('#leave')
 function abandon(){
  if(!session||session.busy||leave.open)return
  dismissHint()
  if(session.next===session.original){exit(cur);return}
  leave.showModal()
 }
 function resume(){
  leave.close()
  session?.last?.focus({preventScroll:true})
 }
 $('#resume').onclick=resume
 $('#drop').onclick=()=>{leave.close();exit(cur)}
 leave.oncancel=e=>{e.preventDefault();resume()}
 leave.onkeydown=e=>e.stopPropagation()
 window.addEventListener('keydown',e=>{
  if(!session||e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.keyCode===229||e.repeat)return
  if(box.open||body.classList.contains('show')||!note.hidden||e.target.closest('aside,dialog'))return
  e.preventDefault();e.stopImmediatePropagation();abandon()
 },true)
 function collect(){
  const {base,blocks,eol}=session
  let out='',last=0
  for(const b of blocks){
   if(!b.field||b.field.value===b.initial)continue
   const value=b.field.value.replaceAll('\n',eol)
   out+=base.slice(last,b.start)+(b.index===0&&b.start===base.length&&base&&!base.endsWith('\n')&&value?eol+eol:'')+value
   last=b.end
  }
  return out+base.slice(last)
 }
 function cache(){
  const s=session
  s.next=collect()
  try{
   if(s.next===s.original)sessionStorage.removeItem(key(cur.path))
   else sessionStorage.setItem(key(cur.path),JSON.stringify({base:s.original,next:s.next}))
   return true
  }catch{return false}
 }
 function size(field){
  if(window.CSS?.supports?.('field-sizing','content'))return
  field.style.height='auto'
  field.style.height=field.scrollHeight+'px'
 }
 const measure=new ResizeObserver(()=>{
  if(session)for(const b of session.blocks)if(b.field)size(b.field)
 })
 function changed(){
  const ok=cache()
  if(session.next===session.original)session.error=false
  if(!session.error)message(ok?'':ui('草稿未暂存','Draft not stored'))
  paint()
 }
 function mount(block,node,focus=false,offset=0){
  const field=document.createElement('textarea')
  field.className='editText';field.rows=1;field.spellcheck=false
  field.setAttribute('aria-label',ui('编辑正文段落 ','Edit paragraph ')+(block.index+1))
  field.value=block.value
  block.field=field
  const wrapper=document.createElement(node.matches('h1,h2,h3,h4,h5,h6')?node.localName:'p')
  wrapper.className='editBlock'
  node.replaceWith(wrapper);wrapper.append(field)
  field.onfocus=()=>{if(session)session.last=field}
  field.oninput=()=>{size(field);changed()}
  field.onkeydown=e=>{
   if(e.isComposing||e.keyCode===229)return
   if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){
    e.preventDefault()
    if(!e.repeat&&!e.altKey&&!e.shiftKey)finish()
    return
   }
   if(e.key==='Enter'&&!e.shiftKey&&!e.altKey&&block.plain){
    // Use the native undo stack. A single Markdown newline is only a soft break.
    e.preventDefault()
    if(!document.execCommand?.('insertText',false,'\n\n')){
     field.setRangeText('\n\n',field.selectionStart,field.selectionEnd,'end')
     field.dispatchEvent(new Event('input',{bubbles:true}))
    }
    return
   }
   if(e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||field.selectionStart!==field.selectionEnd)return
   const before=['ArrowLeft','ArrowUp'].includes(e.key)&&field.selectionStart===0
   const after=['ArrowRight','ArrowDown'].includes(e.key)&&field.selectionEnd===field.value.length
   if(!before&&!after)return
   const dest=session.blocks[block.index+(before?-1:1)]
   if(!dest)return
   e.preventDefault()
   if(!dest.field)mount(dest,dest.node)
   dest.field.focus()
   const caret=before?dest.field.value.length:0
   dest.field.setSelectionRange(caret,caret)
  }
  size(field)
  if(focus){
   field.focus({preventScroll:true});field.setSelectionRange(offset,offset)
  }
 }
 function draw(s){
  const root=$('.prose'),blocks=[],base=s.base
  const prefix=base.match(/^\uFEFF?# +[^\r\n]*(?:\r?\n|$)/)?.[0]||''
  const text=base.slice(prefix.length).trim()
  const start=text?base.indexOf(text,prefix.length):base.length
  const lines=[start]
  for(const m of text.matchAll(/\r\n?|\n/g))lines.push(start+m.index+m[0].length)
  root.innerHTML=renderBody(text,blocks)
  preparePictures(root,cur)
  const nodes=Array.from(root.children).filter(n=>!n.matches('.notes'))
  // Unknown renderer extensions must never map a range to the wrong paragraph.
  if(!nodes.length||nodes.length!==blocks.length){
   root.replaceChildren(document.createElement('p'))
   nodes.splice(0,nodes.length,root.firstElementChild)
   blocks.splice(0,blocks.length,[0,lines.length])
  }
  s.blocks=blocks.map(([a,b],index)=>{
   const end=b<lines.length?lines[b]-(base.slice(lines[b]-2,lines[b])==='\r\n'?2:1):start+text.length
   const initial=base.slice(lines[a],end).replace(/\r\n?/g,'\n')
   return {index,node:nodes[index],start:lines[a],end,initial,value:initial}
  })
  for(const block of s.blocks){
   const node=block.node
   if(node.matches('p')&&node.textContent===block.value&&!node.childElementCount){
    block.plain=true
    mount(block,node)
    continue
   }
   // Preserve rich previews until the reader chooses that block. Edit original
   // Markdown instead of trying to serialize links, tables or images from HTML.
   node.classList.add('editPreview');node.tabIndex=0
   node.title=ui('点击编辑此段 Markdown','Edit this Markdown block')
   const activate=event=>{
    if(!session||s.busy)return
    event.preventDefault();event.stopPropagation()
    let at=0
    const hit=document.caretPositionFromPoint?.(event.clientX,event.clientY)
    if(hit?.offsetNode.nodeType===3&&node.contains(hit.offsetNode)){
     const i=block.value.indexOf(hit.offsetNode.data)
     if(i!==-1)at=i+hit.offset
    }
    mount(block,node,true,at)
   }
   node.addEventListener('click',activate,true)
   node.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')activate(e)}
  }
  measure.observe(root)
  if(s.restored){
   // Reparse the draft independently. The pre-edit version remains the server precondition.
   message(ui('已恢复草稿','Draft restored'))
  }
 }
 function begin(){
  if(!enabled||!cur||session)return
  if(typeof paperNotes!=='undefined'&&!paperNotes.canEdit(cur.path))return
  clearMatches();hideNote();immersive(false);closeDrawer();dismissHint()
  const point=position(),y=main.scrollTop
  let draft
  try{draft=JSON.parse(sessionStorage.getItem(key(cur.path)))}catch{}
  if(typeof draft?.base!=='string'||typeof draft.next!=='string'||draft.next===cur.md)draft=null
  generation++
  session={original:draft?.base??cur.md,base:draft?.next??cur.md,next:draft?.next??cur.md,
   restored:!!draft,eol:cur.md.match(/\r\n?|\n/)?.[0]||'\n',busy:false}
  body.classList.add('editing');header.classList.remove('quiet')
  message('')
  const cancel=document.createElement('button')
  cancel.className='editCancel'
  cancel.textContent=ui('取消','Cancel')
  cancel.dataset.tip='Esc'
  cancel.setAttribute('aria-label',ui('取消编辑','Cancel editing'))
  cancel.setAttribute('aria-keyshortcuts','Escape')
  cancel.onclick=abandon
  $('#editState').after(cancel)
  paint()
  draw(session)
  refresh();main.scrollTop=y;restore(point)
  const first=session.blocks.find(b=>(b.field||b.node).getBoundingClientRect().bottom>header.offsetHeight)||session.blocks[0]
  const target=first.field||first.node
  target.focus({preventScroll:true})
  if(first.field)first.field.setSelectionRange(0,0)
  if(draft&&draft.base!==cur.md)failure(409)
 }
 function exit(doc,to,saved=false){
  const y=main.scrollTop,point=position()
  try{sessionStorage.removeItem(key(cur.path))}catch{}
  measure.disconnect();dismissHint()
  generation++;session=null;body.classList.remove('editing')
  docs=docs.map(d=>d.path===doc.path?doc:d)
  pool=[];cur=doc;head()
  read(doc,true);main.scrollTop=y;restore(point)
  if(to&&to!==doc.path)read(docs.find(d=>d.path===to))
  else main.focus({preventScroll:true})
  if(saved)message(ui('已保存到 GitHub','Saved to GitHub'),true)
  if(saved)raw=''
  if(!saved&&!to&&doc===cur)sync()
 }
 function freeze(on){
  session.busy=on
  for(const b of session.blocks)if(b.field)b.field.readOnly=on
  paint()
 }
 function failure(status){
  session.error=true
  freeze(false)
  message(status===409?ui('原文已变更','Source changed'):status===401?ui('需要写入权限','Write access required'):status===400?ui('检查正文','Check the text'):status===413?ui('正文过长','Text too long'):ui('保存失败','Save failed'))
  const state=$('#editState')
  if(status===401){
   const a=document.createElement('a');a.href='/connect';a.target='_blank';a.rel='noopener'
   a.textContent=ui('连接 GitHub','Connect GitHub');state.append(a)
  }else if(status===409){
   const copy=document.createElement('button');copy.textContent=ui('复制草稿','Copy draft')
   copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(session.next);copy.textContent=ui('已复制','Copied')}
    catch{copy.textContent=ui('复制失败','Copy failed')}
   }
   state.append(copy)
  }
 }
 async function finish(to){
  const s=session
  if(!s||s.busy||leave.open)return
  dismissHint();closeDrawer();dismissPanel()
  cache()
  if(s.next===s.original){exit(cur,to);return}
  if(!s.next.replace(/^\uFEFF?# +[^\r\n]*(?:\r?\n|$)/,'').trim()){failure(400);return}
  freeze(true);message('')
  try{
   const res=await fetch('/api/edit',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({path:cur.path,base:s.original,next:s.next}),signal:AbortSignal.timeout(25000)})
   if(!res.ok){failure(res.status);return}
   if(!(await res.json()).commit){failure(502);return}
  }catch{failure(502);return}
  exit(parse({...cur,md:s.next},cur.i),to,true)
 }
 window.addEventListener('beforeunload',e=>{
  if(session&&session.next!==session.original){e.preventDefault();e.returnValue=''}
 })
 return {tools,refresh,finish,toggle:()=>session?finish():begin(),get active(){return !!session},get generation(){return generation}}
})()
