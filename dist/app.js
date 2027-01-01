const uiPlatform=navigator.userAgentData?.platform||navigator.platform||''
const windowsUI=/^Win/i.test(uiPlatform)
const appleUI=/^(Mac|iOS|iPhone|iPad|iPod)/i.test(uiPlatform)
const shortcutLabel=key=>(appleUI?'⌘ ':'Ctrl ')+key
const shortcutAria=key=>(appleUI?'Meta+':'Control+')+key
document.body.classList.toggle('windows-ui',windowsUI)
const $=s=>document.querySelector(s), main=$('main'), box=$('dialog'), list=$('#list'), q=$('#q')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const svg=(n,w=18)=>'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+icons[n]+'</svg>'
const btn=(a,t,c='',label='')=>'<button data-act="'+esc(a)+'" class="'+c+'" '+(label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':'')+'>'+t+'</button>'
const icon=(a,n,t,c='')=>btn(a,n==='Aa'?'<b>Aa</b>':svg(n,20),'icon '+c,t)
const topics={ai:ui('AI 与个人工具','AI & tools'),career:ui('职业发展','Career'),frontend:ui('前端与设计','Web & design'),life:ui('生活与写作','Life & writing'),thinking:ui('个人思考','Reflections'),investing:ui('投资与经济','Finance'),'data-science':ui('实验与因果推断','Experiments & causality'),'machine-learning':ui('机器学习','Machine learning')}
const themes=[
 [ui('素笺','Paper'),'#fcfbf7','#f3f1eb','#302e29','#736f65','#956921','#fff'],
 [ui('青瓷','Celadon'),'var(--sand-1)','var(--sand-3)','var(--sand-12)','var(--sand-11)','#516783','#fff'],
 [ui('竹简','Bamboo'),'#f3f7f0','#e6ede3','#253b31','#596d60','#36654e','#fcfffa'],
 [ui('描金','Gilt'),'#202223','#191b1c','#e1dfd8','#adaea9','#e2bb76','#303334']]
const fonts=['InterReader,ReaderSans,ExtendedSans,GBSans,ExtraSans,var(--ui)','LoraReader,ReaderSerif,ExtendedSerif,GBSerif,ExtraSerif,var(--song)']
const sizeLimits=[16,32], measureLimits=[336,1200]
const initialPrefs={theme:0,size:18,font:0,bg:0,autoLeading:true,leading:1.85,measure:702,weight:400}
// Keep storage failures local to the affected key. Browsing still works without storage.
const volatileState=new Map()
function stored(key){
 if(volatileState.has(key))return volatileState.get(key)
 try{return localStorage.getItem(key)}catch{return null}
}
function store(key,value){
 try{localStorage.setItem(key,value);volatileState.delete(key)}
 catch{volatileState.set(key,value)}
}
function loadJSON(key){
 try{return JSON.parse(stored(key))}catch{return null}
}
function paths(key){
 const a=loadJSON(key)
 return Array.isArray(a)?[...new Set(a.filter(p=>typeof p==='string'&&p))]:[]
}
function loadPrefs(){
 const source=loadJSON('paperPrefs')||{}
 const next={...initialPrefs}
 for(const key of Object.keys(next)){
  if(typeof source[key]===typeof next[key])next[key]=source[key]
 }
 // Convert legacy character widths before clamping the font size.
 if(Number.isFinite(source.measure)&&source.measureUnit!=='px')next.measure=Math.round(source.measure*next.size)
 next.measureUnit='px'
 if(source.autoLeading===undefined&&Number.isFinite(source.leading)&&source.leading!==1.95)next.autoLeading=false
 if(next.font===2){next.font=1;next.weight=Number.isFinite(source.kaiWeight)?source.kaiWeight:400}
 for(const [key,min,max] of [['size',...sizeLimits],['weight',300,600],['leading',1.5,2.3],['measure',...measureLimits]]){
  const value=Math.max(min,Math.min(max,next[key]))
  next[key]=key==='leading'?+value.toFixed(2):Math.round(value)
 }
 if(!Number.isInteger(next.theme)||!themes[next.theme])next.theme=0
 if(!Number.isInteger(next.font)||!fonts[next.font])next.font=0
 if(!Number.isInteger(next.bg)||next.bg<0||next.bg>(next.theme===3?3:4))next.bg=0
 return next
}
// Each touched article owns its own key. A legacy snapshot may be stale in
// another renderer even after a lock handoff. Never use it to erase a change.
const starPrefix='paperStarV2:'
function loadStars(){
 const dates=new Map(paths('paperStars').map((path,i)=>[path,-i]))
 const keys=new Set(volatileState.keys())
 try{for(const key of Object.keys(localStorage))keys.add(key)}catch{}
 for(const key of keys){
  if(!key.startsWith(starPrefix))continue
  const path=key.slice(starPrefix.length),value=stored(key)
  if(!path||!value)continue
  if(value==='0')dates.delete(path)
  else if(Number.isSafeInteger(+value)&&+value>0)dates.set(path,+value)
 }
 return Array.from(dates.keys()).sort((a,b)=>dates.get(b)-dates.get(a)||(a<b?-1:a>b?1:0))
}
let prefs=loadPrefs(),recent=paths('paperRecent'),stars=loadStars()
let docs=[],cur,tab=0,month,raw='',pool=[]
// Leave room for 540px of prose, two 44px gutters and a scrollbar.
const readingRoom=644
let railWidth=Math.max(220,Math.min(420,Math.round(+stored('readerWidth')||292)))
let drawer=false
const md=markdownit({html:false,typographer:false})
// Only hydrate media in the visible article. Indexing, footnote probes and random excerpts stay offline.
md.renderer.rules.image=(tokens,i)=>{
 const t=tokens[i],alt=t.content,caption=t.attrGet('title')||alt
 return '<span class="paper-image" data-source="'+esc(t.attrGet('src')||'')+'" data-alt="'+esc(alt)+'">'+
  (caption?'<span class="caption">'+esc(caption)+'</span>':'')+'</span>'
}
// Index paths are file names, not URLs. Encode each segment exactly once.
function documentBase(path){
 return new URL('/'+path.split('/').map(encodeURIComponent).join('/'),'https://reader.invalid')
}
function picturePath(path,source){
 try{
  if(!source||/^(?:[a-z][\w+.-]*:|\/\/)/i.test(source))return
  const base=documentBase(path)
  const url=new URL(source,base)
  if(url.origin!==base.origin)return
  const file=decodeURIComponent(url.pathname.slice(1))
  if(!/^(entries|notes|memos|images|assets)\/.+\.(?:jpe?g|png|gif|webp|avif)$/i.test(file)||file.split('/').some(p=>!p||p.startsWith('.')||p.includes('\\')))return
  return file
 }catch{}
}
function preparePictures(root,d){
 for(const node of root.querySelectorAll('.paper-image')){
  const path=picturePath(d.path,node.dataset.source)
  const p=node.parentElement
  const standalone=p.matches('p')&&Array.from(p.childNodes).every(x=>x===node||x.nodeType===3&&!x.textContent.trim())
  const caption=node.querySelector('.caption')
  const img=document.createElement('img')
  img.alt=node.dataset.alt;img.loading='lazy';img.decoding='async'
  const holder=document.createElement(standalone?'figure':'span')
  holder.className=standalone?'illustration':'inline-photo'
  if(standalone){
   p.replaceWith(holder)
   if(caption){
    const description=document.createElement('figcaption')
    description.textContent=caption.textContent
    holder.append(description)
   }
  }else{
   node.replaceWith(holder)
   if(caption)holder.append(caption)
  }
  const linked=!!holder.closest('a')
  const control=document.createElement(linked?'span':'button')
  control.className='photo-open'
  if(!linked){
   control.setAttribute('aria-label',ui('放大查看','Enlarge ')+(img.alt||caption?.textContent||ui('图片','image')))
   control.onclick=()=>showPicture(img,caption?.textContent)
  }
  control.append(img);holder.prepend(control)
  function fail(){
   const message=document.createElement('span')
   message.className='photo-error';message.textContent=ui('图片暂不可用','Image unavailable')
   control.replaceWith(message)
  }
  img.onload=()=>{
   if(!holder.isConnected)return
   if(saved[d.path]&&main.scrollTop===0&&!q.value.trim()&&cur?.path===d.path&&main.scrollHeight>main.clientHeight)restore(saved[d.path])
  }
  img.onerror=fail
  if(path)img.src=hostedIndex?'/api/image?path='+encodeURIComponent(path):'private/media/'+path.split('/').map(encodeURIComponent).join('/')
  else fail()
 }
}
function showPicture(image,caption){
 if(!image.naturalWidth)return
 const viewer=document.createElement('dialog'),img=image.cloneNode()
 img.removeAttribute('style')
 viewer.id='photo-viewer';viewer.setAttribute('aria-label',caption||img.alt||ui('大图','Full image'))
 img.loading='eager'
 const close=document.createElement('button')
 close.setAttribute('aria-label',ui('关闭大图','Close image'))
 close.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6l12 12M6 18 18 6"/></svg>'
 viewer.append(img,close)
 if(caption){
  const label=document.createElement('div');label.textContent=caption;viewer.append(label)
 }
 viewer.onclick=()=>viewer.close()
 viewer.onclose=()=>viewer.remove()
 viewer.onkeydown=e=>e.stopPropagation()
 document.body.append(viewer);viewer.showModal()
 reveal(img,0,4,false,180)
}

md.renderer.rules.table_open=()=>'<div class="table"><table>'
md.renderer.rules.table_close=()=>'</table></div>'
function backgrounds(){return prefs.theme===3?['#202223','#141414','#212938','#302720']: [themes[prefs.theme][1],'#fff','#faf0d9','#e8f1e7','#e8eff6']}
function apply(changed){
 if(changed){
  const latest=loadPrefs()
  for(const k of changed)latest[k]=prefs[k]
  prefs=latest
 }
 let s=document.body.style
 ;['paper','side','ink','mute','gold','white'].forEach((k,i)=>s.setProperty('--'+k,themes[prefs.theme][i+1]))
 s.setProperty('--paper',backgrounds()[prefs.bg]);s.setProperty('--size',prefs.size/16+'rem');s.setProperty('--font',fonts[prefs.font])
 s.setProperty('--weight',prefs.weight)
 setType()
 document.body.classList.toggle('serif',prefs.font===1)
 if(changed||loadJSON('paperPrefs')?.measureUnit!=='px'||loadJSON('paperPrefs')?.font===2)store('paperPrefs',JSON.stringify(prefs))
}
function parse(x,i){
 let diary=x.path.startsWith('entries/'),date=diary?x.path.split('/').pop().slice(0,10):x.md.match(/\b20\d\d-\d\d-\d\d\b/)?.[0]||''
 let topic=x.path.split('/')[1],group=diary?date.slice(0,7):topics[topic]||topic
 let title=x.md.match(/^# +(.+)/)?.[1].trim(),body=x.md.replace(/^# +[^\r\n]*(?:\r?\n|$)/,'').trim()
 let auto=!title||/^\d{4}\s*[-年]/.test(title)
 if(auto)title=x.displayTitle||body.replace(/^[#> *]+/,'').split(/[，。！？\n]/).find(s=>s.length>4)?.slice(0,16)||date||topic
 return {...x,i,date,title,body,group,tab:diary?0:1,featured:diary?!auto:x.featured}
}
function row(d){
 const html=btn('read:'+d.i,(d.tab?'':'<time>'+esc(d.date.slice(5).replace('-','/'))+'</time>')+'<span>'+esc(d.title)+'</span>','row '+(cur===d?'active':''),d.title)
 return cur===d?html.replace('<button','<button aria-current="page"'):html
}
function rows(a){return a.map(row).join('')||'<div class="empty">'+ui('暂无记录','Nothing here yet')+'</div>'}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const ease='cubic-bezier(.32,.72,0,1)'
function motion(el,frames,duration=220){
 if(!reduced.matches)return el.animate(frames,{duration,easing:ease})
}
function reveal(el,x=0,y=0,blur=false,ms=220){
 motion(el,[{opacity:0,transform:'translate('+x+'px,'+y+'px)',filter:blur&&!windowsUI?'blur(3px)':'none'},
 {opacity:1,transform:'none',filter:'none'}],ms)
}
const states=[{top:0},{top:0}]
let visibleTab=-1,searching=false,renderedDocs
list.onclick=e=>{
 const summary=e.target.closest('summary')
 if(!summary)return
 e.preventDefault()
 const d=summary.parentNode
 setFold(d,!d.open||d.classList.contains('closing'))
}
function setFold(d,expand){
 const fold=d.querySelector('.fold'), content=fold.firstElementChild
 const from=fold.getBoundingClientRect().height
 const wasOpen=d.open, style=getComputedStyle(content)
 const start=wasOpen?{opacity:style.opacity,transform:style.transform,filter:style.filter}:null
 fold.getAnimations({subtree:true}).forEach(a=>a.cancel())
 d.open=true
 d.classList.toggle('closing',!expand)
 fold.inert=!expand
 const opened=states[tab].opened
 if(expand)opened.add(d.dataset.key);else opened.delete(d.dataset.key)
 const height=fold.scrollHeight
 const hidden={opacity:0,transform:'translateY(-6px)',filter:height<360&&!windowsUI?'blur(3px)':'none'}
 const visible={opacity:1,transform:'none',filter:'none'}
 const anim=motion(fold,[{height:from+'px'},{height:(expand?height:0)+'px'}],280)
 const finish=()=>{d.open=expand;d.classList.remove('closing')}
 if(!anim){finish();return}
 anim.onfinish=finish
 const fade=motion(content,[start||hidden,expand?visible:hidden],expand?220:180)
 if(!expand)fade.effect.updateTiming({fill:'forwards'})
 return anim
}
// Keep existing controls, focus and open folds when the index changes.
function reconcile(root,html){
 const fresh=document.createElement('div')
 fresh.innerHTML=html
 const key=n=>n.dataset.key??n.dataset.act
 const old=new Map(Array.from(root.children,n=>[key(n),n]))
 let slot=root.firstElementChild
 for(const node of [...fresh.children]){
  let live=old.get(key(node))
  if(live?.matches('details')&&node.matches('details')){
   if(live.firstElementChild.innerHTML!==node.firstElementChild.innerHTML)
    live.firstElementChild.innerHTML=node.firstElementChild.innerHTML
   reconcile(live.querySelector('.fold > div'),node.querySelector('.fold > div').innerHTML)
  }else if(!live||!live.isEqualNode(node))live=node
  if(live!==slot)root.insertBefore(live,slot)
  slot=live.nextElementSibling
 }
 while(slot){const next=slot.nextElementSibling;slot.remove();slot=next}
}
let lastQuery='',searchViews=[]
function sidebar(locate=false,smooth=false){
 contextButton()
 const query=q.value.trim().toLowerCase(), prev=visibleTab,state=states[tab]
 if(prev>=0&&!searching)states[prev].top=list.scrollTop
 if(searching&&lastQuery===query)searchViews[prev]={top:list.scrollTop,key:list.querySelector('.picked')?.dataset.act}
 if(lastQuery!==query)searchViews=[]
 const changed=query!==lastQuery
 lastQuery=query
 const flat=tab&&order!=='group'
 const rebuild=(flat&&!query)||prev!==tab||changed||docs!==renderedDocs
 visibleTab=tab;searching=!!query;renderedDocs=docs
 if(rebuild){
  if(prev!==tab&&tab===1)recentSnapshot=null
  if(cur&&$('footer')&&(changed||prev!==tab))refreshFooter()
  const tabs=$('#tabs')
  tabs.style.setProperty('--index',tab)
  if(!tabs.children.length)tabs.innerHTML=[ui('日记','Journal'),ui('札记','Notes')].map((x,i)=>btn('tab:'+i,x)).join('')
  Array.from(tabs.children).forEach((b,i)=>{
   b.classList.toggle('chosen',i===tab);b.setAttribute('aria-pressed',i===tab)
  })
  if(query){
   const hits=sequence(tab).filter(d=>searchHit(d,query))
   results(hits,query,searchViews[tab])
   return
  }
  setResultMode(false)
  if(flat){
   reconcile(list,rows(sortedMemos()));list.scrollTop=state.top
  }else{
  const groups=new Map()
  for(const d of sequence(tab)){if(!groups.has(d.group))groups.set(d.group,[]);groups.get(d.group).push(d)}
  state.opened??=new Set([tab===cur.tab?cur.group:groups.keys().next().value])
  reconcile(list,[...groups].map(([k,v])=>'<details data-key="'+esc(k)+'" '+(state.opened.has(k)?'open':'')+'><summary>'+svg('ChevronDown',15)+esc(tab?k:english?englishDate(k+'-01',{year:'numeric',month:'long'}):k.replace('-',' 年 ')+' 月')+'<small>'+v.length+'</small></summary><div class="fold"><div>'+rows(v)+'</div></div></details>').join(''))
  list.scrollTop=state.top
  }
  if(prev>=0&&prev!==tab)reveal(list,20*(tab-prev))
 }
 const active=list.querySelector('[data-act="read:'+cur.i+'"]')
 const previous=list.querySelector('[aria-current=page]')
 if(previous!==active){
  previous?.removeAttribute('aria-current')
  previous?.classList.remove('active')
  active?.setAttribute('aria-current','page')
  if(!query)active?.classList.add('active')
 }
 if(!query&&locate&&active)centerRow(active,smooth)
}
function head(){
 $('header').innerHTML=icon('side','PanelLeft',ui('目录','Contents'))+paperEdit.tools(cur)+icon('star','Bookmark',stars.includes(cur.path)?ui('取消收藏','Remove bookmark'):ui('收藏','Bookmark'),stars.includes(cur.path)?'marked':'')+icon('style','Aa',ui('阅读设置','Reading settings'))
 syncSide()
}
function refreshFooter(){
 const foot=$('footer')
 if(!foot)return
 const fresh=footerHTML(cur)
 if(foot.outerHTML!==fresh)foot.outerHTML=fresh
}
function footerHTML(d){
 const term=q.value.trim().toLowerCase()
 const ordered=sequence(d.tab)
 const group=term&&searchHit(d,term)?ordered.filter(x=>searchHit(x,term)):ordered
 const i=group.findIndex(x=>x.path===d.path)
 if(i<0)return '<footer></footer>'
 const prev=group[i-1],next=group[i+1]
 const left=prev?btn('read:'+prev.i,svg('ChevronLeft')+'<span>'+esc(prev.title)+'</span>','prev'):'<span></span>'
 const right=next?btn('read:'+next.i,'<span>'+esc(next.title)+'</span>'+svg('ChevronRight'),'next'):''
 return '<footer>'+left+right+'</footer>'
}
function read(d,keep=false,source){
 if(paperEdit.active){
  if(!keep&&d&&d.path!==cur.path)paperEdit.finish(d.path)
  return
 }
 const term=q.value.trim().toLowerCase()
 if(source?.matches('.result'))pickResult(Array.prototype.indexOf.call(list.children,source))
 if(!d)return
 if(cur&&!keep)savePos()
 const smooth=!!cur&&!keep
 clearMatches();recordRoute(d)
 if(!keep&&document.activeElement===q)q.blur()
 if(!term&&!keep&&cur===d){dismissPanel();closeDrawer();q.value='';tab=d.tab;sidebar(true,true);return}
 if(!keep||term)setLookup(!!term)
 const fromDrawer=drawer&&document.body.classList.contains('show')
 const turn=source?.closest('footer'), direct=source?.closest('#list')&&!q.value
 const dir=turn?(source.classList.contains('prev')?-1:1):0
 if(!keep&&cur?.path!==d.path)rememberRead(d.path)
 cur=d;if(!keep)tab=d.tab
 recent=[d.path,...paths('paperRecent').filter(p=>p!==d.path)].slice(0,100)
 store('paperRecent',JSON.stringify(recent))
 if(!keep){dismissPanel();closeDrawer();main.scrollTop=0}
 document.title=d.title;if(!keep)head();sidebar(!keep,smooth)
 header.classList.remove('quiet')
 header.querySelectorAll('button,[data-shortcut]').forEach(tip)
 let date=displayDate(d)
 let weekday=d.date&&!d.tab?english?englishDate(d.date,{weekday:'long'}):'星期'+'日一二三四五六'[new Date(d.date+'T12:00').getDay()]:''
 $('article').innerHTML='<h1>'+esc(d.title)+'</h1><div class="meta">'+[date,weekday,'0'].filter(Boolean).map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>'+'<div class="prose">'+renderBody(d.body)+'</div>'+footerHTML(d)
 $('.meta > span:last-child').textContent=visibleCount($('.prose'))+ui(' 字',' words')
 preparePictures($('.prose'),d)
 composeArticle(d.tab,!!term);paperNotes.attach(d)
 if(term){
  findInArticle(term)
  if(!keep)main.focus({preventScroll:true})
 }else{
  settleReading(saved[d.path])
  if(fromDrawer&&!keep)main.focus({preventScroll:true})
 }
 lastTop=main.scrollTop
 lastSavedTop=term?null:lastTop
 hideNote();rememberViewport()
 if(!keep&&!term&&!main.scrollTop){
  reveal($('h1'),0,0,false,180);reveal($('.meta'),0,0,false,180)
  reveal($('.prose'),dir*20,direct?-6:0,false,220)
 }
 bindLinks($('article'),d)
 paperEdit.refresh()
}
function bindLinks(root,d){
 root.querySelectorAll('a[href]').forEach(a=>{
  const href=a.getAttribute('href')
  if(/^#(note|ref)-/.test(href)){
   a.onclick=e=>{e.preventDefault();jump(document.getElementById(href.slice(1)))};return
  }
  if(/^https?:/i.test(href)){a.target='_blank';a.rel='noreferrer';return}
  resolveLink(a,d,href)
 })
}
function readTimes(){
 try{
  const times=loadJSON('paperReadTimes')
  if(times&&typeof times==='object'&&!Array.isArray(times))return Object.fromEntries(Object.entries(times).filter(([,stamp])=>Number.isSafeInteger(stamp)&&stamp>0))
 }catch{}
 return {}
}
function rememberRead(path){
 const times=readTimes()
 times[path]=Date.now()
 readingSync.queue('read',path,true,times[path])
 store('paperReadTimes',JSON.stringify(times))
}
function rereadWeight(path,times,now){
 // Older installations only know the order of the last 100 articles.
 if(!Number.isFinite(times[path]))return recent.slice(0,3).includes(path) ? .25:2
 const age=Math.max(0,(now-times[path])/86400000)
 return age<7 ? .25+age/14:1+Math.min(2,(age-7)/42)
}
function random(){
 const eligible=d=>d.tab===tab&&d.path!==cur?.path
 pool=pool.filter(eligible)
 if(!pool.length)pool=docs.filter(eligible)
 if(!pool.length){
  if(!cur)read(docs[0])
  return
 }
 const times=readTimes(),now=Date.now()
 const weights=pool.map(d=>rereadWeight(d.path,times,now))
 let ticket=Math.random()*weights.reduce((a,b)=>a+b,0)
 let index=0
 while(index<weights.length-1&&ticket>=weights[index])ticket-=weights[index++]
 read(pool.splice(index,1)[0])
}
// A fading snapshot never receives focus, pointer events or live updates.
let outgoing
function fadePanel(rect,local,closing=false){
 const copy=box.cloneNode(true)
 copy.removeAttribute('id')
 copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'))
 copy.inert=true
 copy.setAttribute('aria-hidden','true')
 Object.assign(copy.style,{pointerEvents:'none',left:rect.left+'px',top:rect.top+'px',
  width:rect.width+'px',height:rect.height+'px',overflow:'hidden'})
 if(local)Object.assign(copy.style,{background:'transparent',borderColor:'transparent',boxShadow:'none'})
 box.after(copy)
 copy.scrollTop=box.scrollTop
 outgoing=copy
 const from={opacity:getComputedStyle(box).opacity}
 const finish=()=>{copy.remove();if(outgoing===copy)outgoing=null}
 const nested=box.querySelector('.period-menu')
 if(nested)copy.querySelector('.period-menu').scrollTop=nested.scrollTop
 copy.style.transformOrigin='50% 0'
 const fade=closing?copy.animate([from,{opacity:0,transform:'translateY(-3px)'}],
  {duration:120,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'}):motion(copy,[from,{opacity:0}],120)
 fade.onfinish=fade.oncancel=finish
}
function dismissPanel(){
 clearPanelTimers()
 previewOnly=false
 if(!box.open)return
 origin?.setAttribute('aria-expanded','false')
 outgoing?.remove()
 if(!reduced.matches)fadePanel(box.getBoundingClientRect(),false,true)
 box.close()
}
function dialog(title,html,dir=0){
 const prev=box.open?box.getBoundingClientRect():null
 const changing=prev&&box.getAttribute('aria-label')!==title
 const panel=origin?.dataset.act||''
 const offset=16*Math.sign(panels.indexOf(panel)-panels.indexOf(box.dataset.panel))
 const cross=changing&&(box.dataset.panel==='style'||panel==='style')
 const grid=dir&&box.querySelector('.grid:not([inert])')
 outgoing?.remove()
 if(changing&&!previewOnly&&!reduced.matches)fadePanel(prev,!cross)
 box.getAnimations().forEach(a=>a.cancel())
 const focus=box.contains(document.activeElement)?document.activeElement.dataset.act:null
 box.innerHTML='<div class="panel-body">'+html+'</div>'
 box.dataset.panel=panel;box.scrollTop=0
 box.setAttribute('aria-label',title)
 // Hover must leave focus (including an active search field) untouched.
 if(!box.open){
  if(previewOnly)box.open=true
  else box.show()
 }
 place()
 const rect=box.getBoundingClientRect()
 const compact=panel!=='stars'&&panel!=='recent'&&box.scrollHeight<360
 if(!prev||cross){
  box.style.transformOrigin='50% 0'
  motion(box,[{opacity:0,transform:'translateY(-5px) scale(.99)'},{opacity:1,transform:'none'}],previewOnly?120:220)
 }
 else {
  if(!previewOnly&&(changing||rect.height!==prev.height)){
   motion(box,[{height:prev.height+'px',transform:'translate('+(prev.left-rect.left)+'px,'+(prev.top-rect.top)+'px)',overflow:'hidden'},
    {height:rect.height+'px',transform:'none',overflow:'hidden'}],280)
  }
  if(changing&&!previewOnly&&!reduced.matches){
   const content=box.firstElementChild
   motion(content,[{opacity:0,transform:'translateX('+offset+'px)',filter:compact&&!windowsUI?'blur(3px)':'none'},
    {opacity:1,transform:'none',filter:'none'}],220).effect.updateTiming({delay:60,fill:'backwards'})
  }
 }
 if(grid&&!reduced.matches){
  const next=box.querySelector('.grid')
  grid.inert=true;grid.style.cssText='position:absolute;inset:0 0 auto;pointer-events:none'
  const holder=document.createElement('div')
  holder.style.position='relative';next.replaceWith(holder);holder.append(grid,next)
  motion(grid,[{opacity:1},{opacity:0,transform:'translateX('+(-20*dir)+'px)'}],180).onfinish=()=>grid.remove()
  reveal(next,20*dir,0,true,220)
 }
 if(focus&&!changing){
  const target=box.querySelector('[data-act="'+focus+'"]')||box.querySelector('.month button')||box.querySelector('button')
  target?.focus({preventScroll:true})
 }
}
function anniversaryRows(all,now){
 const suffix='-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0')
 const past=all.filter(d=>!d.tab&&d.date.endsWith(suffix)&&Number(d.date.slice(0,4))<now.getFullYear()).sort((a,b)=>b.date.localeCompare(a.date))
 return !past.length?'':'<section class="collection anniversary"><h2>'+ui('往年今日','On this day')+'</h2>'+past.map(d=>btn('read:'+d.i,'<time>'+d.date.slice(0,4)+'</time><span>'+esc(d.title)+'</span>','row',d.date+' '+d.title)).join('')+'</section>'
}
const monthKey=(y,m)=>y+'-'+String(m).padStart(2,'0')
let dayList=''
function calendar(dir=0){
 const [y,m]=month.split('-').map(Number),now=new Date()
 const entries=new Map(),years=[y,now.getFullYear()]
 for(const d of docs){
  if(d.tab)continue
  years.push(Number(d.date.slice(0,4)))
  if(d.group!==month)continue
  if(!entries.has(d.date))entries.set(d.date,[])
  entries.get(d.date).push(d)
 }
 const select=(name,label,value,first,last)=>
  '<div class="period-part"><button data-period="'+name+'" data-first="'+first+'" data-last="'+last+'" aria-label="'+(english?name+' '+value:value+label)+'" aria-haspopup="listbox" aria-expanded="false">'+value+'</button></div><span>'+label+'</span>'
 const prev=m===1?monthKey(y-1,12):monthKey(y,m-1)
 const next=m===12?monthKey(y+1,1):monthKey(y,m+1)
 let h='<div class="bar month">'+(prev<'1000-01'?'<span></span>':icon('month:'+prev,'ChevronLeft',ui('上月','Previous month')))+
  '<div class="period">'+select('year',ui('年',' / '),y,Math.max(1000,Math.min(...years)-10),Math.min(9999,Math.max(...years)+10))+select('month',ui('月',''),m,1,12)+'</div>'+
  (next>'9999-12'?'<span></span>':icon('month:'+next,'ChevronRight',ui('下月','Next month')))+'</div>'
 h+='<div class="grid">'+(english?'Mo Tu We Th Fr Sa Su'.split(' '):[...'一二三四五六日']).map(d=>'<small>'+d+'</small>').join('')+'<span></span>'.repeat((new Date(y,m-1,1).getDay()+6)%7)
 for(let k=1;k<=new Date(y,m,0).getDate();k++){
  const date=month+'-'+String(k).padStart(2,'0'),items=entries.get(date)||[]
  const today=y===now.getFullYear()&&m===now.getMonth()+1&&k===now.getDate()?'today':''
  const cls=today+(items.includes(cur)?' chosen':'')
  const cell=' data-date="'+date+'"'
  if(items.length>1){
   h+=btn('day:'+date,k,cls+' multiple',date+ui('，',', ')+items.length+ui(' 篇',' entries')).replace('<button','<button'+cell+' aria-expanded="'+(dayList===date)+'"')
  }else if(items.length){
   h+=btn('read:'+items[0].i,k,cls,items[0].title).replace('<button','<button'+cell).replace('aria-label="','aria-label="'+date+ui('，',', '))
  }else{
   // Empty days keep week geometry for arrow keys without adding Tab stops.
   h+='<small'+cell+' class="'+today+'" tabindex="-1" role="button" aria-disabled="true" aria-label="'+date+ui('，无文章',', no entries')+'">'+k+'</small>'
  }
 }
 const choices=entries.get(dayList)
 if(!choices||choices.length<2)dayList=''
 const list='<div class="day-fold"'+(dayList?' data-open':' inert')+'><div>'+(dayList?dayRows(choices):'')+'</div></div>'
 dialog(ui('日历','Calendar'),h+'</div>'+list+anniversaryRows(docs,now),dir)
}
function dayRows(items){
 return '<div class="day-list">'+items.map(d=>btn('read:'+d.i,'<span>'+esc(d.title)+'</span>','row'+(d===cur?' active':''),d.title)).join('')+'</div>'
}
function toggleDay(date,source){
 const fold=box.querySelector('.day-fold')
 if(!fold||source.closest('[inert]'))return
 const opening=dayList!==date
 dayList=opening?date:''
 for(const b of box.querySelectorAll('.grid:not([inert]) .multiple'))b.setAttribute('aria-expanded',String(opening&&b===source))
 if(opening)fold.firstElementChild.innerHTML=dayRows(docs.filter(d=>!d.tab&&d.date===date))
 // Keep the month grid mounted. Scrolling while the fold grows would move the tapped date.
 fold.toggleAttribute('inert',!opening)
 fold.toggleAttribute('data-open',opening)
}
let leavingPeriod
function clearLeavingPeriod(){
 leavingPeriod?.remove()
 leavingPeriod=null
}
function closePeriod(focus=false){
 const menu=box.querySelector('.period-menu')
 if(!menu)return
 const trigger=menu.previousElementSibling
 trigger.setAttribute('aria-expanded','false')
 if(focus)trigger.focus({preventScroll:true})
 if(reduced.matches){menu.remove();return}
 // Keep the visible scroll slice during dismissal, even if a selection rebuilds the calendar.
 clearLeavingPeriod()
 const rect=menu.getBoundingClientRect(),top=menu.scrollTop
 const style=getComputedStyle(menu),opacity=style.opacity,font=style.fontSize
 menu.getAnimations().forEach(a=>a.cancel())
 menu.inert=true
 menu.setAttribute('aria-hidden','true')
 Object.assign(menu.style,{position:'fixed',pointerEvents:'none',zIndex:13,
  top:rect.top+'px',left:rect.left+'px',width:rect.width+'px',height:rect.height+'px',
  fontSize:font,transform:'none'})
 box.after(menu)
 menu.scrollTop=top
 leavingPeriod=menu
 const end=()=>{menu.remove();if(leavingPeriod===menu)leavingPeriod=null}
 const fade=menu.animate([{opacity,transform:'none'},{opacity:0,transform:'translateY(-3px) scale(.98)'}],
  {duration:120,easing:'ease-in',fill:'forwards'})
 fade.onfinish=fade.oncancel=end
}
function openPeriod(trigger){
 const isOpen=trigger.getAttribute('aria-expanded')==='true'
 closePeriod()
 if(isOpen)return
 clearLeavingPeriod()
 const menu=document.createElement('div')
 menu.className='period-menu'
 menu.setAttribute('role','listbox')
 menu.setAttribute('aria-label',trigger.dataset.period==='year'?ui('年份','Year'):ui('月份','Month'))
 for(let n=+trigger.dataset.first;n<=+trigger.dataset.last;n++){
  const option=document.createElement('button')
  option.setAttribute('role','option')
  option.setAttribute('aria-selected',String(n===+trigger.textContent))
  option.tabIndex=-1
  option.textContent=n
  menu.append(option)
 }
 trigger.setAttribute('aria-expanded','true')
 trigger.after(menu)
 const pick=menu.querySelector('[aria-selected=true]')
 const room=box.getBoundingClientRect().bottom-trigger.getBoundingClientRect().bottom-14
 if(pick.offsetHeight){
  const count=Math.min(5,Math.max(1,Math.floor((room-14)/pick.offsetHeight)))
  menu.style.maxHeight=(count*pick.offsetHeight+14)+'px'
 }
 menu.scrollTop=pick.offsetTop+(pick.offsetHeight-menu.clientHeight)/2
 pick.focus({preventScroll:true})
 motion(menu,[
  {opacity:0,transform:'translate(-50%,-4px) scale(.975)'},
  {opacity:1,transform:'translate(-50%,0) scale(1)'}
 ],180)
}
box.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-period]')
 if(trigger){openPeriod(trigger);return}
 const opt=e.target.closest('.period-menu [role=option]')
 if(!opt){closePeriod();return}
 const part=opt.parentElement.previousElementSibling.dataset.period
 const [y,m]=month.split('-').map(Number)
 const next=part==='year'?monthKey(+opt.textContent,m):monthKey(y,+opt.textContent)
 closePeriod()
 if(next!==month)calendarStep(next)
 box.querySelector('[data-period="'+part+'"]').focus({preventScroll:true})
})
box.addEventListener('keydown',e=>{
 const menu=box.querySelector('.period-menu')
 if(!menu)return
 if(e.key==='Tab'){closePeriod(true);return}
 if(!['Escape','ArrowDown','ArrowUp','Home','End'].includes(e.key))return
 e.preventDefault();e.stopPropagation()
 if(e.key==='Escape'){closePeriod(true);return}
 const target=e.key==='Home'?menu.firstElementChild:e.key==='End'?menu.lastElementChild:
  e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling
 if(target&&menu.contains(target)){
  target.focus({preventScroll:true})
  const top=target.offsetTop
  if(top<menu.scrollTop)menu.scrollTop=top
  else if(top+target.offsetHeight>menu.scrollTop+menu.clientHeight)menu.scrollTop=top+target.offsetHeight-menu.clientHeight
 }
})
function closeDrawer(){if(drawer)toggle(false)}
function syncSide(){
 const shown=drawer?document.body.classList.contains('show'):!document.body.classList.contains('hide')
 const button=$('header [data-act=side]')
 const leaving=$('aside').contains(document.activeElement)&&!shown
 $('aside').inert=!shown
 main.inert=drawer&&shown
 if(!button)return
 button.setAttribute('aria-controls','side')
 button.setAttribute('aria-expanded',String(shown))
 if(leaving)button.focus({preventScroll:true})
}
function fitSide(){
 const next=innerWidth-railWidth<readingRoom
 if(next!==drawer){
  drawer=next
  document.body.classList.toggle('drawer',drawer)
  document.body.classList.remove('show')
 }
 $('#resize').setAttribute('aria-valuemax',Math.max(220,Math.min(420,innerWidth-readingRoom)))
 syncSide()
}
window.addEventListener('resize',fitSide);fitSide()
// Keep the first visible paragraph at the same reading position as the column reflows.
let anchorFrame
function holdParagraph(){
 cancelAnimationFrame(anchorFrame)
 if(drawer||main.scrollTop<10)return
 const top=$('header').getBoundingClientRect().bottom
 const node=Array.from(document.querySelectorAll('.prose > *')).find(el=>el.getBoundingClientRect().bottom>top)
 if(!node)return
 const start=node.getBoundingClientRect()
 const fraction=(top-start.top)/Math.max(1,start.height)
 const end=performance.now()+(reduced.matches?0:300)
 const adjust=()=>{
  if(!node.isConnected)return
  const rect=node.getBoundingClientRect()
  main.scrollTop+=rect.top+fraction*rect.height-top
  if(performance.now()<end)anchorFrame=requestAnimationFrame(adjust)
 }
 anchorFrame=requestAnimationFrame(adjust)
}
for(const name of ['wheel','touchstart','keydown'])main.addEventListener(name,()=>cancelAnimationFrame(anchorFrame),{passive:true})
function toggle(force,search=false,locate=force===undefined){
 holdParagraph()
 const classes=document.body.classList,wasOpen=classes.contains('show')
 classes.toggle(drawer?'show':'hide',force===undefined?undefined:drawer?force:!force)
 syncSide()
 if(locate&&cur&&!search&&!q.value.trim()&&(drawer?classes.contains('show'):!classes.contains('hide'))){
  tab=cur.tab;sidebar(true,true)
 }
 if(!drawer)return
 if(wasOpen&&!classes.contains('show')){
  $('header [data-act=side]')?.focus({preventScroll:true})
 }else if(!wasOpen&&classes.contains('show')&&!search){
  const row=list.querySelector('[aria-current=page]')
  const target=row?.getClientRects().length?row:list.querySelector('summary,button')
  const focus=q.value?q:target||$('#tabs .chosen')||q
  focus.focus({preventScroll:true})
  focus.scrollIntoView({block:'nearest',inline:'nearest'})
 }
}
function calendarStep(v){
 const dir=v>month?1:-1
 dayList='';month=v;calendar(dir)
}
function lookup(paths){return paths.map(p=>docs.find(d=>d.path===p)).filter(Boolean)}
function paintStars(){
 if(!cur)return
 const b=$('header [data-act=star]'),marked=stars.includes(cur.path)
 b.classList.toggle('marked',marked)
 b.setAttribute('aria-label',marked?ui('取消收藏','Remove bookmark'):ui('收藏','Bookmark'))
 if(box.open&&box.dataset.panel==='stars'){
  const y=box.scrollTop
  showCollection();box.scrollTop=y
 }
}
function refreshStars(){
 stars=loadStars()
 const snapshot=JSON.stringify(stars)
 if(stored('paperStars')!==snapshot)store('paperStars',snapshot)
 paintStars()
}
function changeStar(path){
 const add=!stars.includes(path),stamp=Date.now()
 readingSync.queue('star',path,add,stamp)
 store(starPrefix+path,add?String(stamp):'0')
 refreshStars()
}
window.addEventListener('storage',e=>{
 if(!e.key||e.key==='paperStars'||e.key.startsWith(starPrefix))refreshStars()
 if(!e.key||e.key==='paperRecent'){
  recent=paths('paperRecent')
  if(box.open&&box.dataset.panel==='recent')dialog(ui('历史','History'),rows(lookup(recent)))
 }
 if(!e.key||e.key==='paperPrefs'){
  const anchor=position()
  prefs=loadPrefs();apply();settleReading(anchor)
  if(box.open&&box.dataset.panel==='style')refreshSettings()
 }
 if(!e.key||e.key==='readerPositions')saved=loadPositions()
})
function showCollection(){
 const savedDocs=lookup(stars)
 const featured=docs.filter(d=>d.featured&&!stars.includes(d.path))
 const section=(name,items,empty)=>'<section class="collection"><h2>'+name+'<small>'+items.length+'</small></h2>'+
  (items.length?rows(items):'<p>'+empty+'</p>')+'</section>'
 dialog(ui('收藏与精选','Bookmarks & picks'),section(ui('我的收藏','Bookmarks'),savedDocs,ui('用文首书签收藏文章','Use the bookmark at the top of an entry.'))+
  section(ui('精选文章','Picks'),featured,docs.some(d=>d.featured)?ui('已全部收藏','All picks bookmarked'):ui('暂无精选','No picks yet')))
}
function action(act,source,hover=false){
 let [a,v]=act.split(':')
 if(panels.includes(a)){
  dismissHint()
  clearPanelTimers()
  if(box.open&&origin===source){
   if(previewOnly&&!hover){previewOnly=false;return}
   if(!hover)dismissPanel()
   return
  }
  previewOnly=hover
  origin?.setAttribute('aria-expanded','false');origin=source
  source.setAttribute('aria-expanded','true');hideNote()
 }else if(box.open&&!box.contains(source))dismissPanel()
 if(a==='side'&&body.classList.contains('immersive')){immersive(false);toggle(true,false,true);return}
 const anchor=['theme','font','autoLeading'].includes(a)?position():null
 switch(a){
 case 'read':pool=[];read(docs.find(d=>d.i===+v),false,source);break
 case 'close':dismissPanel();break
 case 'language':switchLanguage();break
 case 'side':toggle();break
 case 'edit':paperEdit.toggle();break
 case 'tab':if(tab===+v)return;tab=+v;pool=[];sidebar();break
 case 'random':random();break
 case 'stars':showCollection();break
 case 'recent':dialog(ui('历史','History'),rows(lookup(recent)));break
 case 'star':changeStar(cur.path)
 motion(source.firstElementChild,[{scale:1},{scale:1.13},{scale:1}],180);break
 case 'calendar':if(tab)sortPanel();else{dayList='';month=cur.tab?docs.find(x=>!x.tab)?.group:cur.group;if(month)calendar();else dialog(ui('日历','Calendar'),rows([]))}break
 case 'order':
  order=v;recentSnapshot=null;store('memoOrder',v)
  dismissPanel();renderedDocs=null;sidebar();list.scrollTop=0
  if(cur.tab)refreshFooter()
  break
 case 'clearSearch':q.value='';q.oninput();q.focus();break
 case 'nextMatch':stepMatch(1);break
 case 'previousMatch':stepMatch(-1);break
 case 'clearMatches':clearMatches();break
 case 'day':toggleDay(v,source);break
 case 'month':calendarStep(v);box.querySelector('[aria-label="'+source.getAttribute('aria-label')+'"]')?.focus({preventScroll:true});break
 case 'autoLeading':prefs.autoLeading=!prefs.autoLeading;apply(['autoLeading','leading']);settleReading(anchor);refreshSettings();break
 case 'theme':prefs.bg=0
 case 'font':prefs[a]=+v;apply(a==='theme'?['theme','bg']:[a]);settleReading(anchor);refreshSettings();break
 case 'preset':{const [,k,n]=act.split(':');adjust(k,+n,true);break}
 case 'style':settings();break
 case 'retry':sync()
 }
}
$('nav').innerHTML=[['random','Dices',ui('随机','Random')],['stars','Star',ui('精选','Picks')],['calendar','CalendarDays',ui('日历','Calendar')],['recent','History',ui('历史','History')]].map(([a,n,t])=>btn(a,svg(n,18)+'<span>'+t+'</span>','',a==='stars'?ui('收藏与精选','Bookmarks & picks'):t).replace(/ title="[^"]*"/,'')).join('')
$('#search').insertAdjacentHTML('afterbegin',svg('Search',16))
const clearQuery=$('#clearQuery')
clearQuery.innerHTML=svg('X',16)
clearQuery.onmousedown=e=>e.preventDefault()
clearQuery.onclick=()=>action('clearSearch',clearQuery)
$('#search').onclick=e=>{
 if(!e.target.closest('button,input'))q.focus()
}
q.oninput=()=>{clearMatches();sidebar()}
box.onclick=e=>{if(e.target===box){let r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismissPanel()}}
document.onclick=e=>{let b=e.target.closest('[data-act]');if(b&&(cur||b.dataset.act==='retry'))action(b.dataset.act,b);if(e.target===$('#shade'))toggle(false)}
const hostedIndex=document.documentElement.hasAttribute('data-index-sync')
let syncing=false,nextId=0,mediaRevision='',syncWarning=false
function updateIndex(next){
 const byPath=new Map(docs.map(d=>[d.path,d]))
 for(const d of next)d.i=byPath.get(d.path)?.i??nextId++
 docs=next;pool=[]
 if(!cur){const target=routedDoc();if(target)read(target);else random();return}
 const current=docs.find(x=>x.path===cur.path)
 if(!current){read(docs[0]);return}
 if($('.prose .photo-error')||cur.body!==current.body||cur.title!==current.title||cur.date!==current.date){
  const anchor=position(),hit=cursor,wasFinding=matches.length>0
  read(current,true)
  if(!wasFinding)clearMatches()
  else if(matches.length)stepMatch(Math.min(hit,matches.length-1))
  if(anchor)restore(anchor);else main.scrollTop=0
  lastTop=main.scrollTop
 }else{
  cur=current;sidebar()
  refreshFooter()
 }
 if(box.open){
  const y=box.scrollTop
  switch(box.dataset.panel){
   case 'stars':showCollection();break
   case 'recent':dialog(ui('历史','History'),rows(lookup(recent)));break
   case 'calendar':if(!tab&&month)calendar();break
  }
  box.scrollTop=y
 }
}
async function sync(){
 if(syncing||paperEdit.active||paperNotes.writing)return
 const generation=paperEdit.generation
 syncing=true
 try{
 async function load(url){
 let r=await fetch(url,{cache:'no-store'})
 if(r.status===404&&!cur&&!hostedIndex)r=await fetch('example.json')
 if(!r.ok)throw Error('Index request failed: '+r.status)
 let s=await r.text()
 if(generation!==paperEdit.generation||paperEdit.active||paperNotes.writing)return
 const state=r.headers?.get('X-Paper-Sync')
 if(state==='current')syncWarning=false
 if(!syncWarning&&['stale','disconnected'].includes(state)){
  syncWarning=true
  paperNotes.say(state==='stale'?ui('GitHub 同步失败，暂时显示缓存','Sync failed. Showing cached entries.'):ui('GitHub 未连接，暂时显示缓存','GitHub disconnected. Showing cached entries.'))
 }
 const revision=r.headers?.get('X-Paper-Revision')||''
 const changedMedia=mediaRevision!==revision
 if(s===raw&&!$('.prose .photo-error')){
  if(changedMedia&&cur&&$('.prose .photo-open')){
   const anchor=position()
   read(cur,true)
   if(anchor)restore(anchor)
  }
  mediaRevision=revision
  return
 }
 let next=JSON.parse(s).map(paperNotes.restore).sort((a,b)=>a.path.startsWith('entries/')&&b.path.startsWith('entries/')?b.path.localeCompare(a.path):a.path.localeCompare(b.path)).map(parse)
 if(!next.length)throw Error()
 updateIndex(next);raw=s;mediaRevision=revision
 }
 if(hostedIndex&&!cur)try{await load('articles.json?cached')}catch{}
 await load('articles.json')
 }catch{console.error(ui('文章索引载入失败','Could not load the library'));if(!cur)$('article').innerHTML=btn('retry',ui('重新加载','Reload'))}finally{syncing=false}
}
preloadReader()
apply()
if(window.ResizeObserver)new ResizeObserver(fitLines).observe($('article'))
else window.addEventListener('resize',fitLines)
document.addEventListener('DOMContentLoaded',async()=>{
 if(readingSync.enabled)await Promise.race([readingSync.exchange(),new Promise(r=>setTimeout(r,1200))])
 sync()
});setInterval(()=>{if(!document.hidden)sync()},60000);document.onvisibilitychange=()=>{if(!document.hidden)sync()}
