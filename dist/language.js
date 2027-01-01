// UI strings only. Never translate Markdown, identifiers or user-supplied titles.
const english=(()=>{
 const requested=new URLSearchParams(location.search).get('lang')
 if(requested==='en'||requested==='zh')return requested==='en'
 try{return localStorage.getItem('paperLanguage')==='en'}catch{return false}
})()
const ui=(zh,en)=>english?en:zh
function englishDate(date,options){
 const value=new Date(date+'T12:00')
 return isNaN(value)?date:value.toLocaleDateString('en-US',options)
}
function switchLanguage(){
 if(paperEdit.active||paperNotes.writing)return
 const url=new URL(location.href)
 const next=ui('en','zh')
 try{localStorage.setItem('paperLanguage',next)}catch{}
 url.searchParams.set('lang',next)
 location.replace(url.href)
}
if(english){
 document.documentElement.lang='en'
 const search=document.getElementById('q')
 search.placeholder='Search'
 search.setAttribute('aria-label','Search all entries')
 document.getElementById('clearQuery').setAttribute('aria-label','Clear search')
 document.getElementById('resize').setAttribute('aria-label','Sidebar width')
 document.getElementById('leaveTitle').textContent='Unsaved changes'
 document.getElementById('drop').textContent='Discard changes'
 document.getElementById('resume').textContent='Keep editing'
}
