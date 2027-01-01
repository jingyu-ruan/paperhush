// Only the pinned Linux headless shell writes reference images. No live URLs.
const {chromium}=require('playwright-core')
const {PNG}=require('pngjs')
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const out='visual-results'
const {execFileSync}=require('node:child_process')
const revision=fs.readFileSync('tests/visual.ref','utf8').trim()
assert.match(revision,/^[a-f0-9]{40}$/)
const originals=new Map()
function original(name){
  if(!originals.has(name))originals.set(name,execFileSync('git',['show',revision+':dist/'+name],{maxBuffer:4000000}))
  return originals.get(name)
}
async function run(){

  const browser=await chromium.launch({args:['--disable-gpu','--font-render-hinting=none']})
  let failures=0
  try{
    for(const lang of ['zh','en']) for(const mobile of [false,true]) for(let theme=0;theme<4;theme++){
      const id=[lang,mobile?'phone':'desktop',theme].join('-')
      const viewport=mobile?{width:390,height:844}:{width:1200,height:800}
      async function render(reference){
        const page=await browser.newPage({viewport,reducedMotion:'reduce',locale:'en-US',timezoneId:'UTC'})
        const errors=[]
        page.on('pageerror',e=>errors.push(e.message))
        await page.route('**/*',route=>{
          const url=new URL(route.request().url())
          const file=url.pathname.slice(1)||'index.html'
          if(url.origin!=='https://reader.test'||!/^[\w.-]+$/.test(file))return route.abort()
          if(file==='articles.json')return route.fulfill({path:'dist/example.json'})
          if(!/\.(css|html|js|woff2|svg)$/.test(file))return route.abort()
          return route.fulfill(reference?{body:original(file),contentType:{css:'text/css',html:'text/html',js:'application/javascript',woff2:'font/woff2',svg:'image/svg+xml'}[file.split('.').pop()]}:{path:'dist/'+file})
        })
        await page.addInitScript(()=>{Object.defineProperty(navigator,'platform',{value:'Win32'});Object.defineProperty(navigator,'userAgentData',{value:{platform:'Windows'}})})
        await page.addInitScript(theme=>localStorage.setItem('paperPrefs',JSON.stringify({theme,font:theme%2})),theme)
        await page.goto('https://reader.test/?lang='+lang+'#/diary/2025-04-0'+(lang==='en'?4:6))
        await page.waitForSelector('article h1')
        if(theme%2===0){
          await page.keyboard.press('a')
          await page.waitForSelector('#box .automatic')
        }
        await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
        assert.deepEqual(errors,[])
        const png=await page.screenshot({animations:'disabled',caret:'hide'})
        await page.close()
        return png
      }
      const before=await render(true), png=await render(false)
      const a=PNG.sync.read(before), b=PNG.sync.read(png)
      assert.equal(a.width,b.width);assert.equal(a.height,b.height)
      const diff=new PNG({width:a.width,height:a.height})
      let changed=0
      for(let i=0;i<a.data.length;i+=4){
        if([0,1,2].some(k=>Math.abs(a.data[i+k]-b.data[i+k])>20)){
          changed++;diff.data[i]=255;diff.data[i+3]=255
        }
      }
      if(changed>32){
        failures++
        fs.mkdirSync(out,{recursive:true})
        fs.writeFileSync(path.join(out,id+'.png'),png)
        fs.writeFileSync(path.join(out,id+'-diff.png'),PNG.sync.write(diff))
        console.error(id,changed,'changed pixels')
        fs.writeFileSync(path.join(out,id+'-before.png'),before)
      }
    }
  }finally{await browser.close()}
  assert.equal(failures,0,'Review visual-results before updating references')
  console.log('16 sample screenshots passed')
}
run().catch(e=>{console.error(e);process.exitCode=1})
