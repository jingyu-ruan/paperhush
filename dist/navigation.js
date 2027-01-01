// Reader URLs use document identifiers, independent of current list order.
function route(d){
 const path=d.tab?'memo/'+d.path.split('/').slice(1).join('/').replace(/\.md$/i,''):'diary/'+d.path.split('/').pop().slice(0,-3)
 return '#/'+path.split('/').map(encodeURIComponent).join('/')
}
function routedDoc(){
 try{return docs.find(d=>decodeURIComponent(route(d))===decodeURIComponent(location.hash))}
 catch{return null}
}
function recordRoute(d){
 const hash=route(d)
 if(location.hash===hash)return
 if(!cur||!routedDoc())history.replaceState(null,'',hash)
 else history.pushState(null,'',hash)
}
history.scrollRestoration='manual'
window.addEventListener('hashchange',()=>{
 if(!docs.length)return
 const target=routedDoc()
 if(paperEdit.active)history.replaceState(null,'',route(cur))
 if(target){pool=[];read(target)}
 else if(cur)history.replaceState(null,'',route(cur))
})

const orders={group:ui('主题','Topic'),created:ui('创建时间','Created'),title:ui('标题','Title'),recent:ui('最近阅读','Last read')}
let order=stored('memoOrder')||'group'
if(!Object.hasOwn(orders,order))order='group'
// Freeze MRU order for this visit so reading the next note never reorders the queue.
let recentSnapshot=null
function sequence(kind){
 if(!kind)return docs.filter(d=>!d.tab)
 if(order!=='group')return sortedMemos()
 const groups=new Map()
 for(const d of docs)if(d.tab){
  if(!groups.has(d.group))groups.set(d.group,[])
  groups.get(d.group).push(d)
 }
 return [...groups.values()].flat()
}
function sortedMemos(){
 if(order==='recent'&&!recentSnapshot)recentSnapshot=recent.slice()
 const rank=new Map((recentSnapshot||recent).map((path,i)=>[path,i]))
 const title=(a,b)=>a.title.localeCompare(b.title,document.documentElement.lang,{numeric:true})
 return docs.filter(x=>x.tab).sort((a,b)=>{
  if(order==='recent')return ((rank.get(a.path)??Infinity)-(rank.get(b.path)??Infinity))||title(a,b)
  if(order==='created')return (Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)||title(a,b)
  return title(a,b)
 })
}
function sortPanel(){
 dialog(ui('排序','Sort'),Object.entries(orders).map(([k,t])=>btn('order:'+k,t,'order'+(order===k?' selected':''))).join(''))
 box.querySelectorAll('.order').forEach(b=>b.setAttribute('aria-pressed',b.classList.contains('selected')))
}
function contextButton(){
 const b=nav.querySelector('[data-act=calendar]')
 const label=tab?ui('排序','Sort'):ui('日历','Calendar')
 if(b.getAttribute('aria-label')===label)return
 b.setAttribute('aria-label',label)
 b.innerHTML=(tab?'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M3 6h12M3 12h8M3 18h4M18 6v14m-4-4 4 4 4-4"/></svg>':svg('CalendarDays',18))+'<span>'+label+'</span>'
}
let locateRequest=0
function centerRow(active,smooth){
 const request=++locateRequest
 const d=active.closest('details')
 function locate(){
  if(request!==locateRequest||!active.isConnected||!active.classList.contains('active'))return
  const row=active.getBoundingClientRect(), bounds=list.getBoundingClientRect()
  if(row.top>=bounds.top&&row.bottom<=bounds.bottom)return
  const top=row.top-bounds.top+list.scrollTop-(list.clientHeight-row.height)/2
  list.scrollTo({top,behavior:smooth&&!reduced.matches?'smooth':'instant'})
 }
 // Measure after the fold settles so scrolling isn't clamped by its old height.
 if(d){
  const opening=!d.open||d.classList.contains('closing')?setFold(d,true):d.querySelector('.fold').getAnimations()[0]
  if(opening){opening.finished.then(locate,()=>{});return}
 }
 locate()
}

const finder=document.createElement('div')
finder.id='matches';finder.hidden=true
finder.innerHTML='<output aria-live="polite"></output>'+btn('previousMatch',svg('ChevronLeft',16),'',ui('上一处','Previous match'))+btn('nextMatch',svg('ChevronRight',16),'',ui('下一处','Next match'))+btn('clearMatches',svg('X',15),'',ui('清除高亮','Clear highlights'))
body.append(finder)
let matches=[],cursor=-1
function clearMatches(){
 for(const group of matches)for(const m of group){
  const p=m.parentNode
  m.replaceWith(m.textContent);p?.normalize()
 }
 document.querySelectorAll('article .matched-url').forEach(n=>n.remove())
 matches=[];cursor=-1;finder.hidden=true
}
function findInArticle(term){
 const words=searchTerms(term)
 for(const a of document.querySelectorAll('.prose a[href]')){
  const href=a.getAttribute('href')
  if(!/^https?:/i.test(href)||!words.some(w=>href.toLowerCase().includes(w)&&!a.textContent.toLowerCase().includes(w)))continue
  const url=document.createElement('span')
  url.className='matched-url';url.textContent=ui('链接 · ','Link · ')+href
  a.after(url)
 }
 const date=$('.meta > span')
 for(const node of document.querySelectorAll('article > h1, article > .meta > span, article > .prose')){
  if(node===date&&words.some(w=>cur.date.includes(w)&&!date.textContent.includes(w))){
   const mark=document.createElement('mark')
   mark.textContent=date.textContent;date.replaceChildren(mark)
   matches.push([mark])
  }else{
   for(const group of highlight(node,words))matches.push(group)
  }
 }
 if(!matches.length)return
 finder.hidden=false
 stepMatch(1)
}
function stepMatch(delta){
 if(!matches.length)return
 if(cursor>=0){savePos();setLookup(true)}
 matches[cursor]?.forEach(m=>m.classList.remove('hit'))
 cursor=(cursor+delta+matches.length)%matches.length
 const group=matches[cursor]
 group.forEach(m=>m.classList.add('hit'))
 finder.querySelector('output').textContent=(cursor+1)+' / '+matches.length
 group[0].scrollIntoView({block:'center',inline:'nearest'})
}
// Only move focus inside an active panel. Opening a hover preview must never
// take the caret from search, and arrowing through results must not open them.
function panelFocus(node){
 if(!node)return
 node.focus({preventScroll:true})
 node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
}
function focusPanelStart(){
 const grid=box.querySelector('.grid:not([inert])')
 if(grid)panelFocus(grid.querySelector('.today')||grid.querySelector('.chosen')||grid.querySelector('[data-date]'))
 else panelFocus(box.querySelector('.order.selected,.row'))
}
function moveInRows(e,container){
 const rows=[...container.querySelectorAll('button.row,button.order')]
 const i=rows.indexOf(e.target)
 if(i<0)return false
 const to={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:rows.length-1}[e.key]
 if(to===undefined)return false
 panelFocus(rows[Math.max(0,Math.min(to,rows.length-1))])
 if(container===box&&to<=0)box.scrollTop=0
 return true
}
// Remember the column when moving from a date to a wider header control.
const calendarReturn=new WeakMap()
function calendarKeys(e){
 const node=e.target,key=e.key
 const fold=box.querySelector('.day-fold[data-open]')
 const expanded=box.querySelector('.grid:not([inert]) [aria-expanded=true]')
 if(fold&&expanded&&key==='Escape'){
  toggleDay(dayList,expanded);panelFocus(expanded);return true
 }
 const rows=node.closest('.day-list,.anniversary')
 if(rows){
  if(key==='ArrowUp'&&node===rows.querySelector('.row')){
   panelFocus(calendarReturn.get(rows)||expanded||box.querySelector('.grid:not([inert]) [data-date]:last-child'))
   return true
  }
  return moveInRows(e,rows)
 }
 const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[key]
 const bar=node.closest('.month')
 if(bar){
  if(!delta)return false
  const buttons=[...bar.querySelectorAll('button')]
  if(Math.abs(delta)===1)panelFocus(buttons[buttons.indexOf(node)+delta])
  if(key==='ArrowDown'){
   const grid=box.querySelector('.grid:not([inert])')
   const column=node.dataset.period==='year'?2:node.dataset.period==='month'?4:
    node===buttons[0]?0:6
   const cell=grid.children[7+column]
   panelFocus(calendarReturn.get(node)||(cell.dataset.date?cell:grid.children[14+column]))
  }
  return true
 }
 if(!node.dataset.date)return false
 if(node.classList.contains('multiple')&&(key==='Enter'||key===' ')){
  if(!e.repeat){
   if(node!==expanded)toggleDay(node.dataset.date,node)
   panelFocus(box.querySelector('.day-list .row'))
  }
  return true
 }
 if(!delta)return false
 const grid=node.parentElement
 // The first seven children are weekday labels. Blank cells are skipped.
 const index=Array.prototype.indexOf.call(grid.children,node)
 const column=index%7
 if((delta===-1&&column===0)||(delta===1&&column===6))return true
 let target=grid.children[index+delta]
 if(!target?.dataset.date){
  if(delta===-7){
   const bar=box.querySelector('.month')
   target=column===0?bar.firstElementChild:column===6?bar.lastElementChild:
    bar.querySelector(column<=3?'[data-period=year]':'[data-period=month]')
   if(!target.matches('button'))target=bar.querySelector(column===0?'[data-period=year]':'[data-period=month]')
   calendarReturn.set(target,node)
  }else if(delta===7){
   const section=box.querySelector('.anniversary')
   if(section)calendarReturn.set(section,node)
   target=section?.querySelector('.row')
  }else return true
 }
 if(target){
  if(expanded)toggleDay(dayList,expanded)
  panelFocus(target)
 }
 return true
}
box.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||box.querySelector('.period-menu'))return
 const panel=box.dataset.panel
 const moved=panel==='calendar'&&!tab?calendarKeys(e):
  ['stars','recent','calendar'].includes(panel)&&moveInRows(e,box)
 if(moved){e.preventDefault();e.stopPropagation()}
})
let modifierTimer
function releaseKeys(){
 clearTimeout(modifierTimer)
 body.classList.remove('showKeys')
}
window.addEventListener('keydown',e=>{
 if(e.repeat)return
 releaseKeys()
 if(!['Control','Meta'].includes(e.key)||e.altKey||e.shiftKey||box.open)return
 modifierTimer=setTimeout(()=>{
  dismissHint()
  header.classList.remove('quiet')
  body.classList.add('showKeys')
 },500)
})
window.addEventListener('keyup',releaseKeys)
window.addEventListener('blur',releaseKeys)
document.addEventListener('visibilitychange',releaseKeys)
document.addEventListener('pointerdown',releaseKeys)

// Show the value under the pointer without altering the chosen preset.
const sliderPreview=document.createElement('output')
sliderPreview.className='range-preview';sliderPreview.hidden=true
box.addEventListener('pointermove',e=>{
 const tick=e.target.closest('.ticks button')
 const track=e.target.closest('.track')
 if(!track||e.pointerType==='touch'||(!tick&&!e.target.dataset.range)){
  sliderPreview.hidden=true;return
 }
 const slider=track.querySelector('[type=range]')
 const [,min,max,step]=specs[slider.dataset.range]
 const rect=slider.getBoundingClientRect()
 const ratio=Math.max(0,Math.min(1,(e.clientX-rect.left-7)/(rect.width-14)))
 const value=tick?Number(tick.dataset.act.split(':')[2]):Number((min+Math.round(ratio*(max-min)/step)*step).toFixed(2))
 track.append(sliderPreview);sliderPreview.hidden=false
 sliderPreview.textContent=value
 sliderPreview.style.left=(7+(value-min)/(max-min)*(rect.width-14))+'px'
})
box.addEventListener('pointerleave',()=>sliderPreview.hidden=true)
box.addEventListener('click',e=>{
 const b=e.target.closest('.ticks button')
 if(!b)return
 const number=b.closest('.field').querySelector('[type=number]')
 motion(number,[{backgroundColor:'var(--tint)'},{backgroundColor:'transparent'}],180)
})

function resolveLink(a,d,href){
 let path,hash
 try{
  const url=new URL(href,documentBase(d.path))
  path=decodeURIComponent(url.pathname.slice(1))
  hash=decodeURIComponent(url.hash.slice(1)).toLowerCase()
 }catch{a.onclick=missingLink;return}
 if(/^\.agents\/skills\/[\w-]+\/SKILL\.md$/.test(path)){
  const repo=document.documentElement.dataset.contentRepo
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo||'')){a.onclick=missingLink;return}
  a.href='https://github.com/'+repo+'/blob/main/'+path
  a.target='_blank';a.rel='noreferrer';return
 }
 a.onclick=e=>{
  e.preventDefault()
  if(/^(notes|memos)\/README\.md$/.test(path)||path==='entries/'){
   q.value='';clearMatches();tab=Number(/^(notes|memos)\/README\.md$/.test(path))
   pool=[];immersive(false);toggle(true);sidebar(true);return
  }
  const target=docs.find(x=>x.path===path)
  if(!target)return missingLink(e)
  if(target.path!==cur.path)read(target)
  if(!hash)return
  const section=[...document.querySelectorAll('article h2,article h3')].find(h=>h.textContent.replaceAll(' ','-').toLowerCase()===hash)
  if(section)section.scrollIntoView()
  else missingLink(e)
 }
}
let missingTimer
function missingLink(e){
 e?.preventDefault()
 let notice=$('#missingLink')
 if(!notice){
  notice=document.createElement('div');notice.id='missingLink'
  notice.setAttribute('role','status');body.append(notice)
 }
 notice.textContent=ui('暂时找不到链接的目标','Link target unavailable');notice.hidden=false
 clearTimeout(missingTimer);missingTimer=setTimeout(()=>notice.hidden=true,2400)
}
