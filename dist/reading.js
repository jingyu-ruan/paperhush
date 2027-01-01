const body=document.body, header=$('header'), rail=$('aside'), grip=$('#resize')
const shortcuts={random:'R',stars:'S',calendar:'C',recent:'H',original:'O',edit:'E',star:'B',style:'A',side:shortcutLabel('\\')}
function tip(b){
 const key=shortcuts[b.dataset.shortcut||b.dataset.act]
 if(!key)return
 if(['style','recent','stars','calendar'].includes(b.dataset.act)){b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','box')}
 b.dataset.tip=key
 b.removeAttribute('title')
 b.setAttribute('aria-keyshortcuts',b.dataset.act==='side'?shortcutAria('\\'):key)
}
document.querySelectorAll('nav button').forEach(tip)
let origin
function place(){
 if(!box.open)return
 const rect=origin?.getBoundingClientRect()
 const right=origin?.closest('header')
 const x=rect&&rect.right>0&&!origin.closest('[inert]')?(right?rect.right-box.offsetWidth:rect.left):12
 const y=rect&&rect.right>0&&!origin.closest('[inert]')?Math.max(8,rect.bottom+6):60
 box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-8,x))+'px'
 const limit=box.dataset.panel==='style'?innerHeight:innerHeight*.75
 box.style.maxHeight=Math.max(100,Math.min(limit,innerHeight-y-10))+'px'
 box.style.top=y+'px'
}
new ResizeObserver(place).observe(box)
window.addEventListener('resize',place)
box.addEventListener('close',()=>{if(!box.open){origin?.setAttribute('aria-expanded','false');origin=null}})
function renderBody(text,blocks){
 const notes=new Map()
 // Let Markdown identify fenced code first. Examples there are literal text.
 let clean=text.replace(/\r\n?/g,'\n')
 if(/^\[\^[\w-]+\]:/m.test(clean)){
  const lines=clean.split('\n'),literal=new Set()
  for(const t of md.parse(clean,{})){
   if(t.type!=='fence'||!t.map)continue
   for(let j=t.map[0];j<t.map[1];j++)literal.add(j)
  }
  for(let i=0;i<lines.length;i++){
   if(literal.has(i))continue
   const m=lines[i].match(/^\[\^([\w-]+)\]:[ \t]*(.*)$/)
   if(!m)continue
   const value=[m[2]]
   lines[i]=''
   while(i+1<lines.length&&/^(    |\t)/.test(lines[i+1])){
    value.push(lines[++i].replace(/^(    |\t)/,''))
    lines[i]=''
   }
   notes.set(m[1],value.join('\n'))
  }
  clean=lines.join('\n')
 }
 const hits=new Map()
 const env={notes,hits}
 let html
 if(blocks){
  const tokens=md.parse(clean,env)
  for(const token of tokens)if(token.level===0&&token.map&&token.nesting>=0)blocks.push(token.map)
  html=md.renderer.render(tokens,md.options,env)
 }else html=md.render(clean,env)
 if(!hits.size)return html
 html+='<ol class="notes">'
 // Map insertion order follows first citation. Keep Markdown keys for durable links.
 for(const [key,{number,count}] of hits){
  html+='<li tabindex="-1" id="note-'+key+'">'+md.renderInline(notes.get(key))
  for(let j=1;j<=count;j++)html+=' <a href="#ref-'+key+'-'+j+'" aria-label="'+ui('返回正文 ','Back to text ')+number+'">↩</a>'
  html+='</li>'
 }
 return html+'</ol>'
}
md.inline.ruler.before('link','note',(state,silent)=>{
 if(!state.env.notes||state.src[state.pos]!=='[')return false
 const m=state.src.slice(state.pos).match(/^\[\^([\w-]+)\]/)
 if(!m||!state.env.notes.has(m[1]))return false
 if(!silent){
  state.push('note','sup',0).meta={key:m[1]}
 }
 state.pos+=m[0].length;return true
})
md.renderer.rules.note=(tokens,i,options,{hits})=>{
 const {key}=tokens[i].meta
 if(!hits.has(key))hits.set(key,{number:hits.size+1,count:0})
 const hit=hits.get(key),number=hit.number,n=++hit.count
 return '<sup><a id="ref-'+key+'-'+n+'" href="#note-'+key+'" data-note-number="'+number+'" aria-label="'+ui('脚注 ','Footnote ')+number+'">['+number+']</a></sup>'
}
function jump(node){
 if(!node)return
 node.focus?.({preventScroll:true})
 node.scrollIntoView({block:'center'})
 motion(node,[{backgroundColor:'var(--tint)'},{backgroundColor:'transparent'}],750)
}
let resultIndex=0
// Parse full dates before whitespace splitting so month/day digits cannot match independently.
function searchTerms(term){
 const normalized=term.trim().toLowerCase().replace(chineseDate,isoDate)
 return [...new Set(normalized.split(/\s+/).filter(Boolean))].sort((a,b)=>b.length-a.length)
}
// Search a folded copy but slice the original text, including expanded lowercase
// characters and Chinese dates of varying length.
const chineseDate=/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g
function isoDate(_,y,m,d){return y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')}
function* occurrences(text,words){
 const lower=text.toLowerCase()
 const dates=words.some(w=>/\d{4}-\d\d-\d\d/.test(w))&&text.includes('年')
 let folded=lower,offsets
 if(dates||lower.length!==text.length){
  offsets=[]
  folded=''
  function append(start,end,value){
   folded+=value
   for(let j=0;j<value.length;j++)offsets.push([start,end])
  }
  let i=0
  function copy(to){
   while(i<to){
    const ch=String.fromCodePoint(text.codePointAt(i))
    append(i,i+ch.length,ch.toLowerCase());i+=ch.length
   }
  }
  if(dates)for(const m of text.matchAll(chineseDate)){
   copy(m.index)
   append(i,i+m[0].length,isoDate(...m));i+=m[0].length
  }
  copy(text.length)
 }
 let start=0
 while(start<folded.length){
  let at=Infinity,length=0
  for(const word of words){
   const i=folded.indexOf(word,start)
   if(i>=0&&i<at){at=i;length=word.length}
  }
  if(!length)return
  start=at+length
  if(offsets){
   yield [offsets[at][0],offsets[start-1][1]]
   while(start<offsets.length&&offsets[start][0]===offsets[start-1][0])start++
  }else yield [at,start]
 }
}
// Inline emphasis and links do not break a sentence. Paragraphs and table cells do.
function textRuns(root,visit,skipNotes=false){
 let nodes=[],text=''
 function flush(){
  if(text.trim())visit(text,nodes)
  nodes=[];text=''
 }
 function walk(el){
  for(const n of Array.from(el.childNodes)){
   if(n.nodeType===3){
    nodes.push({n,start:text.length})
    text+=n.data
   }else if(n.nodeType===1){
    if(skipNotes&&n.tagName==='SUP')continue
    const boundary=n.matches('p,div,br,li,pre,td,th,h1,h2,h3,h4,h5,h6,blockquote,figure,figcaption,.matched-url')
    if(boundary)flush()
    walk(n)
    if(boundary)flush()
   }
  }
 }
 walk(root);flush()
}
// Count rendered labels and note bodies before search adds URL hints.
function visibleCount(root){
 let count=0
 textRuns(root,text=>{
  count+=text.match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{M}\p{N}])+/gu)?.length||0
 },true)
 return count
}
function highlight(root,words){
 const groups=[]
 textRuns(root,(text,nodes)=>{
  const pieces=new Map()
  let i=0
  for(const [start,end] of occurrences(text,words)){
   const group=[]
   while(i<nodes.length&&nodes[i].start+nodes[i].n.length<=start)i++
   for(let j=i;j<nodes.length&&nodes[j].start<end;j++){
    const {n,start:offset}=nodes[j]
    if(!n.length)continue
    const from=Math.max(0,start-offset),to=Math.min(n.length,end-offset)
    const mark=document.createElement('mark')
    mark.textContent=n.data.slice(from,to)
    if(!pieces.has(n))pieces.set(n,{parts:[],last:0})
    const chunk=pieces.get(n)
    chunk.parts.push(n.data.slice(chunk.last,from),mark)
    chunk.last=to
    group.push(mark)
   }
   if(group.length)groups.push(group)
  }
  for(const [n,{parts,last}] of pieces)n.replaceWith(...parts,n.data.slice(last))
 })
 return groups
}
function displayDate(d){
 if(english&&d.date)return englishDate(d.date,{year:'numeric',month:'long',day:'numeric'})
 return d.date?d.date.replace(/-(\d+)-(\d+)/,(_,m,day)=>' 年 '+Number(m)+' 月 '+Number(day)+' 日'):''
}
const searchCache=new WeakMap()
function searchFields(d){
 if(searchCache.has(d))return searchCache.get(d)
 const fields=[]
 function add(kind,text){
  if(!text.trim())return
  const normalized=text.toLowerCase()
  const dated=text.includes('年')?normalized.replace(chineseDate,isoDate):normalized
  fields.push({kind,text,normalized,dated})
 }
 add(ui('标题','Title'),d.title);add(ui('日期','Date'),displayDate(d));add(ui('日期','Date'),d.date)
 // Plain paragraphs need no Markdown parser or detached DOM.
 if(!/[^\p{L}\p{N} ，。！？、：；“”‘’（）\n]/u.test(d.body)){
  for(const line of d.body.split('\n'))add(ui('正文','Text'),line)
 }else{
  const fragment=document.createElement('div')
  fragment.innerHTML=renderBody(d.body)
  textRuns(fragment,text=>add(ui('正文','Text'),text))
  for(const a of fragment.querySelectorAll('a[href]')){
   const href=a.getAttribute('href')
   if(/^https?:/i.test(href))add(ui('链接','Link'),href)
  }
 }
 searchCache.set(d,fields)
 return fields
}
let queryCache
function searchHit(d,term){
 if(queryCache?.term!==term)queryCache={term,words:searchTerms(term),hits:new WeakMap()}
 const {words,hits}=queryCache
 if(hits.has(d))return hits.get(d)
 const fields=searchFields(d)
 let hit
 for(const word of words){
  const field=fields.find(f=>f.normalized.includes(word)||f.dated.includes(word))
  if(!field){hit=null;break}
  if(!hit||hit.kind===ui('标题','Title'))hit={...field,word}
 }
 hits.set(d,hit)
 return hit
}
function markedText(text,words){
 let start=0,html=''
 for(const [i,end] of occurrences(text,words)){
  html+=esc(text.slice(start,i))+'<mark>'+esc(text.slice(i,end))+'</mark>'
  start=end
 }
 return html+esc(text.slice(start))
}
// Keep the article being read separate from the highlighted search candidate.
function setResultMode(on){
 q.setAttribute('aria-expanded',String(on))
 q.removeAttribute('aria-activedescendant')
 if(on){
  list.setAttribute('role','listbox')
  list.setAttribute('aria-label',ui('搜索结果','Search results'))
 }else{
  list.removeAttribute('role')
  list.removeAttribute('aria-label')
 }
}
function results(a,term,view){
 setResultMode(a.length>0)
 resultIndex=0
 if(!a.length){
  const other=docs.filter(d=>d.tab!==tab&&searchHit(d,term)).length
  const name=tab?ui('日记','Journal'):ui('札记','Notes')
  const label=other?english?'Show '+other+' in '+name:'查看'+name+'中的 '+other+' 条结果':ui('清除搜索','Clear search')
  list.innerHTML='<div class="empty no-hits" role="status">'+(other&&!english?(tab?ui('札记','Notes'):ui('日记','Journal'))+'中':'')+
   ui('未找到 ','No matches for ')+'<mark>'+esc(q.value.trim())+'</mark>'+btn(other?'tab:'+(1-tab):'clearSearch',label)+'</div>'
 }else{
  const words=searchTerms(term)
  if(view?.key)resultIndex=Math.max(0,a.findIndex(d=>'read:'+d.i===view.key))
  list.innerHTML=a.map((d,index)=>{
   const hit=searchHit(d,term)
   const [i,end]=occurrences(hit.text,[hit.word]).next().value||[0,hit.word.length]
   const excerpt=(i>15?'…':'')+hit.text.slice(Math.max(0,i-15),end+32)+(end+32<hit.text.length?'…':'')
   const description=hit.kind===ui('标题','Title')?'':'<small>'+(hit.kind===ui('正文','Text')?'':hit.kind+' · ')+markedText(excerpt,words)+'</small>'
   const current=d===cur?' aria-current="page"':''
   return '<button id="result-'+d.i+'" data-act="read:'+d.i+'" class="row result" role="option" tabindex="-1" aria-selected="false"'+current+'><span>'+markedText(d.title,words)+'</span>'+description+'</button>'
  }).join('')
  pickResult(resultIndex)
 }
 list.scrollTop=view?.top||0
}
function pickResult(index){
 const row=list.children[index]
 if(!row)return
 const previous=list.children[resultIndex]
 previous?.classList.remove('picked')
 previous?.setAttribute('aria-selected','false')
 resultIndex=index
 row.classList.add('picked')
 row.setAttribute('aria-selected','true')
 q.setAttribute('aria-activedescendant',row.id)
}
function selectResult(delta){
 if(list.getAttribute('role')!=='listbox')return
 const count=list.children.length
 pickResult((resultIndex+delta+count)%count)
 list.children[resultIndex].scrollIntoView({block:'nearest'})
}
function loadPositions(){
 const data=loadJSON('readerPositions'),positions=Object.create(null)
 if(data&&typeof data==='object'&&!Array.isArray(data)){
  for(const [path,p] of Object.entries(data)){
   if(Array.isArray(p)&&Number.isSafeInteger(p[0])&&p[0]>=0&&Number.isFinite(p[1])&&
      (p[2]==null||typeof p[2]==='string'))positions[path]=p
  }
 }
 return positions
}
let saved=loadPositions()
function position(){
 const nodes=$('.prose')?.children
 if(!nodes||main.scrollTop<5)return null
 const top=header.offsetHeight
 let i=0,end=nodes.length
 while(i<end){
  const mid=(i+end)>>1
  if(nodes[mid].getBoundingClientRect().bottom>top)end=mid
  else i=mid+1
 }
 if(i===nodes.length)return null
 const r=nodes[i].getBoundingClientRect()
 return [i,(header.offsetHeight-r.top)/Math.max(1,r.height),nodes[i].textContent.slice(0,96)]
}
function restore(p){
 if(!p)return
 const nodes=Array.from($('.prose')?.children||[])
 let n=nodes[Math.min(p[0],nodes.length-1)]
 if(p[2]&&n?.textContent.slice(0,96)!==p[2]){
  const same=nodes.filter(el=>el.textContent.slice(0,96)===p[2])
  n=same.sort((a,b)=>Math.abs(nodes.indexOf(a)-p[0])-Math.abs(nodes.indexOf(b)-p[0]))[0]||n
 }
 if(n){const r=n.getBoundingClientRect();main.scrollTop+=r.top+p[1]*r.height-header.offsetHeight}
}
// Remember the previous layout's anchor before the browser applies a new viewport.
let viewportWidth=innerWidth,viewportAnchor
function rememberViewport(){
 if(innerWidth===viewportWidth)viewportAnchor={path:cur?.path,point:position()}
}
window.addEventListener('resize',()=>{
 if(innerWidth===viewportWidth)return
 viewportWidth=innerWidth
 fitLines()
 if(cur&&viewportAnchor?.path===cur.path)restore(viewportAnchor.point)
 rememberViewport()
})
let saveTimer,lastTop=0,lastSavedTop=0
// A lookup stays temporary even after closing the finder. Only a reader's
// scroll, not a reflow or scrollIntoView, should replace the saved paragraph.
let lookupOnly=false,lookupIntent
function setLookup(active){
 lookupOnly=active;lookupIntent=null
 readingSync.reset()
}
function resumeOnScroll(e){
 if(!lookupOnly||e.defaultPrevented||e.ctrlKey||e.metaKey)return
 if(e.type==='keydown'){
  if(!['PageDown','PageUp','Home','End','ArrowDown','ArrowUp',' '].includes(e.key))return
  if(e.target.closest('aside,input,textarea,select,dialog,[contenteditable]')||e.key===' '&&e.target.closest('button'))return
 }else if(e.type.startsWith('pointer')&&(!e.buttons||e.target!==main))return
 lookupIntent={top:main.scrollTop,until:performance.now()+1000}
}
for(const type of ['wheel','touchmove','pointerdown','pointermove'])main.addEventListener(type,resumeOnScroll,{passive:true})
window.addEventListener('keydown',resumeOnScroll)
function savePos(){
 if(paperEdit.active)return
 clearTimeout(saveTimer)
 if(lookupOnly)return
 if(!cur||!readingSync.moved())return
 readingSync.reset()
 // Closing an idle tab must not erase another tab's newer position.
 if(main.scrollTop===lastSavedTop)return
 lastSavedTop=main.scrollTop
 const p=position()
 saved=loadPositions()
 const before=saved[cur.path]
 if(p&&main.scrollHeight-main.scrollTop-main.clientHeight>12)saved[cur.path]=p
 else delete saved[cur.path]
 if(JSON.stringify(before)===JSON.stringify(saved[cur.path]))return
 readingSync.queue('pos',cur.path,saved[cur.path]||null)
 store('readerPositions',JSON.stringify(saved))
}
window.addEventListener('pagehide',savePos)
document.addEventListener('visibilitychange',()=>{if(document.hidden)savePos()})
main.addEventListener('scroll',()=>{
 rememberViewport()
 const y=main.scrollTop
 if(lookupOnly&&lookupIntent?.until>performance.now()&&y!==lookupIntent.top)lookupOnly=false
 if(y<40||y<lastTop-4)header.classList.remove('quiet')
 else if(y>lastTop+6&&!box.open)header.classList.add('quiet')
 if(Math.abs(y-lastTop)>4)lastTop=y
 hideNote();clearTimeout(saveTimer);saveTimer=setTimeout(savePos,240)
})
document.addEventListener('pointermove',e=>{if(e.clientY<48)header.classList.remove('quiet')})
let wasHidden
function immersive(on){
 if(on&&paperEdit.active)return
 if(on===body.classList.contains('immersive'))return
 if(on)wasHidden=body.classList.contains('hide')
 body.classList.toggle('immersive',on)
 toggle(on?false:!drawer&&!wasHidden)
 header.classList.toggle('quiet',on)
}
main.ondblclick=e=>{
 if(e.target.matches('main,article,.prose')&&!getSelection().toString())immersive(!body.classList.contains('immersive'))
}
function width(w){
 const limit=drawer?420:Math.min(420,innerWidth-readingRoom)
 railWidth=w=Math.max(220,Math.min(limit,Math.round(w)))
 body.style.setProperty('--rail',w+'px')
 grip.setAttribute('aria-valuenow',w)
 store('readerWidth',String(w))
}
width(railWidth)
grip.setAttribute('aria-valuemin',220)
let resizing
grip.onpointerdown=e=>{
 grip.setPointerCapture(e.pointerId);resizing=position();body.classList.add('resizing')
}
grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId)){width(e.clientX);restore(resizing)}}
grip.onlostpointercapture=()=>body.classList.remove('resizing')
grip.ondblclick=()=>{holdParagraph();width(292)}
grip.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();holdParagraph();width(rail.offsetWidth+(e.key==='ArrowRight'?10:-10))}}
document.onkeydown=e=>{
 if(e.target.matches('.editText'))return
 if(!cur||document.getElementById('photo-viewer')||e.isComposing||e.altKey)return
 const key=e.key.toLowerCase()
 if(e.ctrlKey||e.metaKey){
  if(key==='enter'&&paperEdit.active&&!e.shiftKey&&!box.open&&!e.target.closest('input,textarea,select,dialog,[contenteditable]')){
   e.preventDefault()
   if(!e.repeat)paperEdit.finish()
   return
  }
  if(key==='k'||e.code==='Backslash'){
   e.preventDefault();dismissPanel();immersive(false)
   if(key==='k'){toggle(true,true);q.focus();q.select()}else toggle()
  }
  return
 }
 if(key==='escape'&&note.matches(':not([hidden])')){hideNote();return}
 if(e.target.matches('[data-number]'))return
 if(box.open&&key==='escape'){e.preventDefault();escapePanel();return}
 if(box.open&&e.target.matches('input,select')&&key!=='escape')return
 if(box.open&&['f','[',']'].includes(key))dismissPanel()
 if(key==='escape'){
  if((e.target===q||e.target===clearQuery)&&q.value){e.preventDefault();action('clearSearch',clearQuery);return}
  if(matches.length)clearMatches()
  else if(q.value){q.value='';sidebar();q.blur()}
  else if(drawer&&body.classList.contains('show'))toggle(false)
  else if(e.target===q)q.blur()
  else if(body.classList.contains('immersive'))immersive(false)
  return
 }
 if(e.target===q){
  if(key==='enter'){e.preventDefault();(list.querySelector('.picked')||list.querySelector('button'))?.click()}
  if(['arrowup','arrowdown'].includes(key)&&q.value.trim()){e.preventDefault();selectResult(key==='arrowup'?-1:1)}
  return
 }
 if(e.target.matches('input,textarea,select,[contenteditable]')||e.repeat)return
 if(key==='enter'&&matches.length&&!box.open&&!e.target.closest('button,a')){
  e.preventDefault();stepMatch(e.shiftKey?-1:1);return
 }
 if(key==='f'){immersive(!body.classList.contains('immersive'));return}
 if(key==='['||key===']'){
  $(key==='['?'footer .prev':'footer .next')?.click()
  return
 }
 const act=Object.keys(shortcuts).find(a=>shortcuts[a].toLowerCase()===key)
 // These controls are optional. Use the actual anchor for native new-tab
 // behavior, and never treat a typed E as a request to save or retry.
 if(act==='original'||act==='edit'){
  const target=header.querySelector(act==='original'?'a.original':'[data-act=edit]')
  if(!target||e.defaultPrevented||e.keyCode===229||e.target.isContentEditable||
     e.target.closest('dialog')||document.querySelector('dialog[open]:not(#box)')||
     (act==='edit'&&paperEdit.active))return
  e.preventDefault()
  header.classList.remove('quiet')
  dismissPanel()
  target.click()
  return
 }
 // The dice handles R on release or hold, sharing the pointer timer.
 if(act&&act!=='random'){
  e.preventDefault();header.classList.remove('quiet');action(act,$('[data-act="'+act+'"]'))
  if(box.open&&['calendar','recent','stars'].includes(act))focusPanelStart()
 }
}
