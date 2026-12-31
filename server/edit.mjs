// Called only after the same-origin, signed-in user and repository token checks.
// The host provides an owner-specific snapshot and an authenticated Contents API client.
export async function editArticle(input,{list,request,remember}){
 const {path,base,next}=input||{}
 if(typeof path!=='string'||!/^(entries|notes|memos)\/.+\.md$/i.test(path)||
    path.includes('\\')||path.split('/').some(s=>!s||s.startsWith('.'))||!list.some(x=>x.path===path)||
    typeof base!=='string'||typeof next!=='string'||!next.trim()||next.includes('\0'))return {status:400}
 const title=s=>s.match(/^\uFEFF?# +[^\r\n]*(?:\r?\n|$)/)?.[0]||''
 const prefix=title(base)
 if(!next.startsWith(prefix)||!next.slice(prefix.length).trim())return {status:400}
 const utf8=new TextEncoder().encode(next)
 if(utf8.length>1024*1024)return {status:413}
 const route='/contents/'+path.split('/').map(encodeURIComponent).join('/')
 const fail=code=>({status:[401,403].includes(code)?401:[404,409,422].includes(code)?409:502})
 const response=await request(route)
 if(!response.ok)return fail(response.status)
 const file=await response.json()
 if(file.path!==path||file.type!=='file'||file.encoding!=='base64'||!file.sha||typeof file.content!=='string')return {status:409}
 const source=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Uint8Array.from(atob(file.content),c=>c.charCodeAt(0)))
 // A timed-out PUT may already have succeeded. Never create a duplicate commit.
 let commit=file.sha
 if(source!==next){
  if(source!==base)return {status:409}
  let binary=''
  for(let i=0;i<utf8.length;i+=8192)binary+=String.fromCharCode(...utf8.subarray(i,i+8192))
  const saved=await request(route,{message:'编辑正文 · '+path.split('/').pop(),sha:file.sha,content:btoa(binary)})
  if(!saved.ok)return fail(saved.status)
  commit=(await saved.json()).commit?.sha
  if(!commit)return {status:502}
 }
 await remember(path,base,next)
 return {status:200,commit}
}
