// Verify the fonts actually supplying glyphs. A computed stack alone can't detect missing WOFF2 files.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {chromium} = require('playwright-core')
const dist = path.resolve(__dirname, '../dist')
const origin = 'https://reader.test/'
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8').replace('<html ', '<html data-editable ')
const executablePath = [process.env.CHROMIUM_PATH, chromium.executablePath(),
  '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ...['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].flatMap(key =>
    ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p => path.join(process.env[key] || '',p)))
].find(p => p && path.isAbsolute(p) && fs.existsSync(p))

async function checkShortcuts(page, mod, label) {
  const press = key => page.keyboard.press(mod+'+'+key)
  const side = page.locator('header [data-act=side]')
  const edit = page.locator('header [data-act=edit]')
  const search = page.locator('#q')
  const directory = label+' \\'
  await side.waitFor()
  assert.equal(await page.locator('#search kbd').innerText(),label+' K')
  assert.equal(await search.getAttribute('aria-keyshortcuts'),mod+'+K')
  assert.equal(await side.getAttribute('aria-keyshortcuts'),mod+'+\\')
  await side.hover()
  const cap = page.locator('#shortcutHint:not([hidden]) kbd')
  assert.equal(await cap.innerText(),directory)
  await page.mouse.move(660,390)
  await page.keyboard.down(mod)
  await page.waitForSelector('body.showKeys')
  assert.equal(await side.evaluate(el => getComputedStyle(el,'::before').content),JSON.stringify(directory))
  await page.keyboard.up(mod)
  await press('Backslash')
  assert.equal(await side.getAttribute('aria-expanded'),'false')
  await press('k')
  assert.ok(await search.evaluate(el => document.activeElement === el))
  await page.keyboard.press('Escape')
  await edit.click()
  assert.equal(await edit.getAttribute('data-tip'),label+' Enter')
  assert.equal(await edit.getAttribute('aria-keyshortcuts'),mod+'+Enter')
  await page.keyboard.insertText('修改')
  assert.equal(await edit.innerText(),'保存')
  await edit.hover()
  assert.equal(await cap.innerText(),label+' Enter')
  await page.keyboard.press('Escape')
  await page.locator('#drop').click()
  assert.equal(await edit.getAttribute('data-tip'),'E')
  console.log('Platform shortcut labels and keys passed for '+mod)
}

async function check(browser, scale, mac=false) {
  const ctx = await browser.newContext({deviceScaleFactor:scale, reducedMotion:'reduce', viewport:{width:1280,height:800}})
  if (mac) await ctx.addInitScript(() => {
    // Safari reports MacIntel without the User-Agent Client Hints API.
    Object.defineProperty(navigator,'userAgentData',{value:undefined})
    Object.defineProperty(navigator,'platform',{value:'MacIntel'})
  })
  else if (process.platform!=='win32') await ctx.addInitScript(() => {
    Object.defineProperty(navigator,'userAgentData',{value:{platform:'Windows'}})
    Object.defineProperty(navigator,'platform',{value:'Win32'})
  })
  await ctx.route('**/*', route => {
    const url = route.request().url()
    if (url.split('?')[0] === origin) return route.fulfill({contentType:'text/html',body:html})
    const asset = url.slice(origin.length)
    if (!url.startsWith(origin) || !/^(articles\.json|[\w.-]+\.(js|css|woff2|svg))$/.test(asset)) return route.abort()
    const file = path.join(dist, asset === 'articles.json' ? 'example.json' : asset)
    if (fs.lstatSync(file).isSymbolicLink()) return route.abort()
    return route.fulfill({path:file})
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(5000)
  const shards = []
  page.on('request',r=>{
    const name=r.url().split('/').pop()
    if (/^han(Sans|Serif)-/.test(name)) shards.push(name)
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(origin+'#/diary/2025-04-06')
  if (scale===1) {
    await checkShortcuts(page,mac?'Meta':'Control',mac?'⌘':'Ctrl')
    assert.deepEqual(errors,[])
    if (mac) return ctx.close()
    await page.reload()
  }
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  async function fonts(selector, expected=/^Noto Sans SC\b/) {
    const el = page.locator(selector).first()
    await el.waitFor()
    const stack = await el.evaluate(async n => {
      const family = getComputedStyle(n).fontFamily
      await document.fonts.ready
      return family.replace(/[" ]/g,'')
    })
    assert.match(stack, /^InterReader,ReaderSans,ExtendedSans,GBSans,ExtraSans,/, selector+' uses '+stack)
    const {root} = await cdp.send('DOM.getDocument')
    const {nodeId} = await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector})
    const {fonts} = await cdp.send('CSS.getPlatformFontsForNode',{nodeId})
    assert.ok(fonts.length && fonts.every(f => f.isCustomFont && expected.test(f.familyName)),
      selector+' at '+scale+'x rendered with '+JSON.stringify(fonts))
  }
  const press = key => page.keyboard.press(key)
  await page.waitForSelector('h1')
  await page.evaluate(() => {
    // A new control outside the existing panels must inherit the same default.
    const probe = document.createElement('button')
    probe.id='uiProbe'
    probe.textContent='取消，保存。'
    document.body.append(probe)
    if (devicePixelRatio>1) { prefs.theme=3; prefs.font=1; apply() }
  })
  // Confirm actual body glyphs in both reading styles, independent of OS fonts.
  await page.evaluate(() => {
    const probe=document.createElement('span')
    probe.id='readerGlyph'
    probe.textContent='玥'
    document.querySelector('.prose p').append(probe)
    probe.getBoundingClientRect()
    return document.fonts.ready.then(()=>true)
  })
  const {root}=await cdp.send('DOM.getDocument')
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#readerGlyph'})
  const rendered=await cdp.send('CSS.getPlatformFontsForNode',{nodeId})
  assert.ok(rendered.fonts.some(f=>f.isCustomFont && f.familyName.startsWith(scale>1?'Noto Serif SC':'Noto Sans SC')),
    'Reader glyph fallback: '+JSON.stringify(rendered.fonts))
  // Both halves of the GB set must interpolate intermediate weights.
  const ink=await page.locator('#readerGlyph').evaluate(async el=>{
    const family=getComputedStyle(el).fontFamily
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=100
    const context=canvas.getContext('2d',{willReadFrequently:true})
    return Promise.all(['丐','禅','玥'].map(async ch=>{
      const samples=[]
      for(const weight of [400,450,500]){
        const spec=weight+' 72px '+family
        await document.fonts.load(spec,ch)
        context.font=spec
        context.clearRect(0,0,100,100)
        context.fillText(ch,8,78)
        samples.push(context.getImageData(0,0,100,100).data.reduce((a,b)=>a+b,0))
      }
      return samples
    }))
  })
  for(const [a,b,c] of ink)assert.ok(a<b && b<c,'Body font failed to interpolate '+[a,b,c])
  assert.deepEqual(shards,[],'Common text and existing supplemental characters should not fetch shards')
  for(const [i,ch] of ['㐀','𠂇'].entries()){
    await page.locator('#readerGlyph').evaluate(async(n,text)=>{
      n.textContent=text
      n.getBoundingClientRect()
      await document.fonts.ready
    },ch)
    const glyphs=await cdp.send('CSS.getPlatformFontsForNode',{nodeId})
    assert.ok(glyphs.fonts.length && glyphs.fonts.every(f=>f.isCustomFont),JSON.stringify(glyphs))
    assert.equal(shards.length,i+1)
    assert.ok(shards[i].startsWith(scale>1?'hanSerif-':'hanSans-'))
  }
  await page.locator('#readerGlyph').evaluate(n=>n.remove())
  await fonts('#uiProbe')
  await page.locator('#uiProbe').evaluate(n => n.remove())
  await fonts('#list .row span')
  await fonts('#list .row time', /^Inter\b/)
  const edit = page.locator('header [data-act=edit]')
  const cancel = page.locator('.editCancel')
  // Hold the pointer through the pressed state. A keyboard shortcut never exercises :active.
  await page.emulateMedia({reducedMotion:'no-preference'})
  await edit.hover()
  await page.mouse.down()
  const pressed = await edit.evaluate(button => {
    for (const a of button.getAnimations({subtree:true})) a.finish()
    const icon = button.querySelector('svg')
    const ratio = icon.getBoundingClientRect().width / parseFloat(getComputedStyle(icon).width)
    // Sample the label as soon as the pencil is replaced, before a short transition can finish.
    const observer = new MutationObserver(() => {
      observer.disconnect()
      const text = document.createRange()
      text.selectNodeContents(button)
      const bounds = () => {
        const {x,y,width,height} = text.getBoundingClientRect()
        return [x,y,width,height]
      }
      const start = bounds()
      const transitions = button.getAnimations()
      for (const a of transitions) a.currentTime = a.effect.getTiming().duration / 2
      const middle = bounds()
      for (const a of transitions) a.finish()
      window.editFrames = [start,middle,bounds()]
    })
    observer.observe(button,{childList:true})
    return ratio
  })
  await page.mouse.up()
  assert.ok(pressed < 1,'Pencil should retain press feedback')
  await page.waitForFunction(() => window.editFrames)
  const [start,middle,end] = await page.evaluate(() => window.editFrames)
  assert.deepEqual(start,end,'完成 must be stable from the first frame')
  assert.deepEqual(middle,end,'完成 must not bounce during release')
  assert.equal(await edit.innerText(),'完成')
  await edit.click()
  await page.mouse.move(640,400)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.locator('main').focus()
  await press('e')
  assert.equal(await edit.innerText(),'完成')
  assert.ok(await cancel.isHidden())
  await fonts('header [data-act=edit]')
  await press('Escape')
  assert.equal(await page.locator('.editText').count(),0)
  await press('e')
  const field = page.locator('.editText').first()
  const initial = await field.inputValue()
  await page.keyboard.insertText('修改。')
  assert.equal(await edit.innerText(),'保存')
  await fonts('header [data-act=edit]')
  await fonts('.editCancel')
  await cancel.hover()
  await page.waitForSelector('#shortcutHint:not([hidden])')
  assert.equal(await page.locator('#shortcutHint').textContent(),'取消编辑Esc')
  await fonts('#shortcutHint', /^(Noto Sans SC|Inter)\b/)
  await field.dispatchEvent('keydown',{key:'Escape',isComposing:true})
  assert.ok(await page.locator('#leave').isHidden())
  // Capture the first style update after each real Esc. Polling would miss short fades on busy runners.
  async function escapeDialog(open, duration) {
    await page.evaluate(() => {
      const dialog = document.querySelector('#leave')
      window.leaveFrames = null
      const observer = new MutationObserver(() => {
        observer.disconnect()
        const animations = dialog.getAnimations({subtree:true}).filter(a => a.effect.target === dialog)
        const frames = {}
        for (const a of animations) {
          const target = a.effect.pseudoElement || 'dialog'
          const ms = a.effect.getTiming().duration
          if (a.transitionProperty === 'opacity') {
            const values = a.effect.getKeyframes().map(k => Number(k.opacity))
            a.currentTime = ms/2
            const opacity = Number(getComputedStyle(dialog,a.effect.pseudoElement).opacity)
            frames[target] = {ms, values, fading:opacity>0 && opacity<1}
          }
        }
        window.leaveFrames = {open:dialog.open, frames, count:animations.length}
        // Finish this direction before testing the reverse. No sleeps or wall-clock tolerances.
        for (const a of animations) a.finish()
      })
      observer.observe(dialog,{attributes:true,attributeFilter:['open']})
    })
    await press('Escape')
    const result = await page.evaluate(() => window.leaveFrames)
    const step = open ? 'Esc open' : 'Esc close'
    assert.equal(result?.open, open, step)
    if (!duration) {
      assert.equal(result.count,0,step+' must be instant with reduced motion')
    } else {
      for (const layer of ['dialog','::backdrop']) {
        assert.deepEqual(result.frames[layer], {
          ms:duration, values:open ? [0,1] : [1,0], fading:true
        }, step+' '+layer+' must visibly fade at '+scale+'x')
      }
    }
  }
  await escapeDialog(true,0)
  await fonts('#leaveTitle')
  await fonts('#drop')
  await fonts('#resume')
  assert.equal(await page.evaluate(() => document.activeElement.id),'resume')
  // Keep the keyboard ring inside either action while hovering its neighbour.
  for (const [focused,hovered] of [['resume','drop'],['drop','resume']]) {
    await page.locator('#'+hovered).hover()
    const [left,right] = await page.locator('#leave button').evaluateAll(buttons => buttons.map(button => {
      const {width,height,top} = button.getBoundingClientRect()
      return {width,height,top}
    }))
    assert.deepEqual(left,right)
    const ring = await page.locator('#'+focused).evaluate(button => {
      const style = getComputedStyle(button)
      return {visible:button.matches(':focus-visible'),width:parseFloat(style.outlineWidth),
        offset:parseFloat(style.outlineOffset)}
    })
    assert.ok(ring.visible && ring.width>0 && ring.width+ring.offset<=0,focused+' needs an inset focus ring')
    await press(focused==='resume'?'Shift+Tab':'Tab')
  }
  await escapeDialog(false,0)
  assert.ok(await field.evaluate(n => document.activeElement===n && n.selectionStart===3))
  assert.equal(await field.inputValue(),'修改。'+initial)
  await cancel.click()
  await press('Enter')
  assert.equal(await field.inputValue(),'修改。'+initial)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await escapeDialog(true,180)
  await escapeDialog(false,120)
  assert.ok(await field.evaluate(n => document.activeElement===n && n.selectionStart===3))
  await cancel.click()
  await page.locator('#drop').click()
  assert.equal(await page.locator('.prose p').first().innerText(), initial)
  assert.deepEqual(errors,[])
  if(scale===1&&!mac){
    const original = await page.locator('article h1').innerText()
    await press('a')
    const leading=page.locator('#box .automatic')
    await leading.hover()
    assert.equal(await leading.evaluate(el=>getComputedStyle(el).textDecorationLine),'none')
    await leading.focus()
    assert.equal(await leading.evaluate(el=>getComputedStyle(el).textDecorationLine),'none')
    await leading.click()
    assert.equal(await leading.getAttribute('aria-pressed'),'false')
    await leading.click()
    assert.equal(await leading.getAttribute('aria-pressed'),'true')
    await page.locator('#box .language').click()
    await page.waitForSelector('html[lang=en] article h1')
    assert.equal(await page.locator('article h1').innerText(),original)
    assert.equal(await page.locator('#q').getAttribute('placeholder'),'Search')
    await press('c')
    await page.waitForSelector('dialog[aria-label=Calendar][open]')
    await press('Escape')
    await press('Control+k')
    await page.locator('#q').fill('windowsill')
    await page.locator('#list .result').first().click()
    await page.waitForSelector('article .prose mark')
    assert.equal(await page.locator('article h1').innerText(),'The last train')
    await press('Escape')
    await page.setViewportSize({width:390,height:820})
    await press('a')
    await page.locator('#box .language').click()
    await page.waitForSelector('html[lang=zh-CN] article h1')
    assert.equal(await page.locator('article h1').innerText(),'The last train')
    assert.deepEqual(errors,[])
  }
  await ctx.close()
  console.log('Windows UI fonts, editing and Esc fades passed in Chromium at '+scale+'x')
}
async function run(){
  assert.ok(executablePath,'Install Chromium with npx playwright-core install chromium or set CHROMIUM_PATH')
  const browser = await chromium.launch({executablePath})
  try {
    for (const scale of [1,1.25]) await check(browser,scale)
    await check(browser,1,true)
  }
  finally { await browser.close() }
}
run().catch(e => { console.error(e); process.exitCode=1 })
