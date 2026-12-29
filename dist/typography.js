// Estimate glyphs per line from the used column, including narrow split views.
function suggestedLeading(count,font){
 const base=count<=22?1.72:count<=28?1.76:count<=34?1.8:count<=40?1.85:1.9
 return +(base+[0,.02][font]).toFixed(2)
}
function columnLeading(el){
 const style=getComputedStyle(el)
 const pitch=parseFloat(style.fontSize)+(parseFloat(style.letterSpacing)||0)
 return suggestedLeading(Math.round(el.clientWidth/pitch),prefs.font)
}
function fitLines(){
 const article=$('article')
 if(!prefs.autoLeading||!article.clientWidth)return
 const value=columnLeading(article)
 prefs.leading=value
 document.body.style.setProperty('--leading',value)
 if(box.querySelector('[data-field="leading"]'))paint('leading')
}
function setType(){
 const s=document.body.style
 const tracking=prefs.font===1 ? .008 : 0
 s.setProperty('--size',prefs.size/16+'rem')
 s.setProperty('--tracking',tracking+'em')
 s.setProperty('--measure',prefs.measure+(CSS.supports('width','1ic')?'ic':'em'))
 s.setProperty('--leading',prefs.leading)
 fitLines()
}
function preloadReader(){
 const url=prefs.font===1?'notoserifsc':'notosanssc'
 const link=document.createElement('link')
 Object.assign(link,{rel:'preload',as:'font',type:'font/woff2',crossOrigin:'anonymous',href:url+'.woff2'})
 document.head.append(link)
}
let reflowTicket=0
function settleReading(anchor){
 const ticket=++reflowTicket
 restore(anchor)
 if(!anchor||!document.fonts)return
 const top=main.scrollTop
 document.fonts.ready.then(()=>{
  if(ticket===reflowTicket&&Math.abs(top-main.scrollTop)<2)restore(anchor)
 })
}
// Keep short quantities and compound names together without rewriting the text.
function keepPhrases(root){
 const pattern=/\b(?:Apple (?:Watch|Health)|Full Fine-tuning|GPT-\d+(?:\.\d+)?|\d{1,4}(?:\.\d+)?[ \u00a0]?(?:[KMGT]B|px|kg|ms|年|月|日|%))(?![a-zA-Z0-9])/gi
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
 const nodes=[]
 while(walker.nextNode()){
  const node=walker.currentNode
  if(/[0-9]|apple |full /i.test(node.data)&&!node.parentElement.closest('pre,code,a,kbd,samp,mark,.phrase'))nodes.push(node)
 }
 for(const node of nodes){
  const parts=[]
  let start=0
  for(const m of node.data.matchAll(pattern)){
   const span=document.createElement('span')
   span.className='phrase'
   span.textContent=m[0]
   parts.push(node.data.slice(start,m.index),span)
   start=m.index+m[0].length
  }
  if(start)node.replaceWith(...parts,node.data.slice(start))
 }
}
function composeArticle(note,searching){
 wheatEnd($(".prose"))
 const lead=note?$('.prose > blockquote:first-child'):null
 if(lead?.querySelector('p:first-child > strong:first-child')?.textContent==='对话摘要')lead.classList.add('abstract')
 if(!searching){
  keepPhrases($('h1'))
  keepPhrases($('.prose'))
 }
 fitLines()
}

// Keep the signature outside the searchable text and before footnotes.
function wheatEnd(prose){
 let tail=prose.querySelector(':scope > :last-child')
 while(tail?.matches('.notes,hr'))tail=tail.previousElementSibling
 if(!tail)return
 const mark=document.createElement('span')
 mark.className='wheat-end'
 mark.setAttribute('aria-hidden','true')
 while(tail.matches('blockquote,ul,ol,li')&&tail.lastElementChild?.matches('p,ul,ol,li,blockquote'))tail=tail.lastElementChild
 if(tail.matches('pre,table'))tail.after(mark)
 else tail.append(mark)
}
