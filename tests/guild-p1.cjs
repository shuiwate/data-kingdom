// Production build served only on loopback. Browser contexts do not use player storage.
const {chromium}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const http=require('node:http')
const {gzipSync}=require('node:zlib')
const assert=require('node:assert/strict')
const dist=path.resolve(process.env.GUILD_DIST || 'tmp/guild-p1-dist')
const out=path.resolve(process.env.GUILD_OUTPUT || 'outputs/guild-p1')
const urlKey='data-kingdom.v1'
const options=process.argv.slice(2)
const pages=options.length?options:['layout','teach','time','audio','stress','perf']
const file=(name,data)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data,null,2))
const issues=[]
fs.mkdirSync(out,{recursive:true})
const cache=new Map()
const server=http.createServer((req,res)=>{
  const name=req.url.split('?')[0]
  const asset=path.resolve(dist,'.'+(name==='/'?'/index.html':name))
  const ext=path.extname(asset).slice(1)
  const type={html:'text/html; charset=utf-8',js:'application/javascript',css:'text/css',wasm:'application/wasm',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2'}[ext]
  if(!type||!asset.startsWith(dist+path.sep)||!fs.existsSync(asset)||!fs.statSync(asset).isFile()){
    res.writeHead(404);return res.end()
  }
  const gzip=/^(js|css|svg|html|wasm)$/.test(ext)
  if(!cache.has(asset)){
    const data=fs.readFileSync(asset)
    cache.set(asset,gzip?gzipSync(data):data)
  }
  res.writeHead(200,{'content-type':type,'cache-control':'public,max-age=3600',...(gzip?{'content-encoding':'gzip'}:{}),'content-length':cache.get(asset).length})
  res.end(cache.get(asset))
})
let browser,base
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const wait=(p,s)=>p.locator(s).first().waitFor()
const read=(p,s)=>p.locator(s).first().innerText()
const editor=p=>p.locator('textarea')
const ready=p=>wait(p,'.g-actions .g-gold[aria-disabled="false"]')
const first='SELECT name FROM villagers'
async function open(opts={},prefs={},number=0){
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',...opts})
  p.setDefaultTimeout(12000)
  p.on('pageerror',e=>{issues.push(e.message);console.error(e.message)})
  await p.addInitScript(([key,prefs,n])=>{
    if(location.protocol!=='http:')return
    if(!localStorage.getItem(key+'.preferences'))localStorage.setItem(key+'.preferences',JSON.stringify(prefs))
    if(!localStorage.getItem(key)&&n) localStorage.setItem(key,JSON.stringify({started:true,current:n,best:Array(12).fill(0).fill(3,0,n)}))
  },[urlKey,prefs,number])
  return p
}
const go=async(p,where)=>{await p.goto(base+'#/guild'+where,{waitUntil:'domcontentloaded'});await wait(p,'.guild main h1')}
const write=async(p,q)=>{await editor(p).fill(q);await ready(p)}
const close=p=>p.context().close()
async function shape(){
  const assets=fs.readdirSync(path.join(dist,'assets'))
  const sum=re=>assets.filter(n=>re.test(n)).reduce((s,n)=>s+fs.statSync(path.join(dist,'assets',n)).size,0)
  const engine=sum(/^(?:sql\.worker|sql-wasm-browser)/)
  const sprite=fs.readFileSync('src/guild/glyphs.svg','utf8')
  const glyphs=[...sprite.matchAll(/<symbol id="(g-[^"]+)"/g)].map(m=>m[1])
  const names=[...fs.readFileSync('docs/数据王国-设计系统与核心魔法物件规范.md','utf8').split('\n## 4.')[1].split('\n## 5.')[0].matchAll(/\x60(g-[a-z-]+)\x60/g)].map(m=>m[1])
  assert.deepEqual([...new Set(glyphs)].sort(),[...new Set(names)].sort())
  assert.equal(glyphs.length,37)
  const css=fs.readFileSync('src/guild/tokens.css','utf8').split('}')[0]
  const tokens=Object.fromEntries([...css.matchAll(/(--g-[a-z0-9-]+):\s*([^;]+);/g)].map(m=>m[1]&&[m[1],m[2]]))
  assert.equal(Object.keys(tokens).length,154)
  assert.equal(tokens['--g-cast'],'840ms')
  const sizes={engine,icons:sum(/^glyphs-/),font:sum(/^Inscription/)}
  assert.ok(engine<=720*1024&&sizes.icons<=32768&&sizes.font<=260*1024)
  for(const f of fs.readdirSync('public/guild/compact')){
    sizes[f]=fs.statSync('public/guild/compact/'+f).size
    assert.ok(sizes[f]<=(f.startsWith('guard-')?64:260)*1024)
  }
  const bases=css.split('/* 设计系统第 1 节')[0]
  const sources=Object.fromEntries(Object.keys(tokens).map(k=>[k,k==='--g-cast'?'最终路线图 D01':bases.includes(k+':')?'docs/art/folio.css':'设计系统第 1 节']))
  file('inventory',{sizes,glyphs,tokens,sources})
  console.log('Inventory',engine,'bytes SQL, 154 tokens, 37 symbols')
}

async function timingSample(mobile,index) {
  const size=mobile?{width:360,height:800}:{width:1440,height:900}
  const p=await open({viewport:size,isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference'})
  const c=await p.context().newCDPSession(p)
  await c.send('Network.enable')
  await c.send('Network.clearBrowserCache')
  await c.send('Network.emulateNetworkConditions',{offline:false,latency:mobile?150:60,
    downloadThroughput:(mobile?4:10)*1e6/8,uploadThroughput:1e6})
  if(mobile)await c.send('Emulation.setCPUThrottlingRate',{rate:4})
  await p.addInitScript(()=>{
    window.marks={}
    function check(){
      for(const [name,s] of Object.entries({heading:'.g-title h1',play:'.g-title button.g-start',response:'.g-loading, .g-mission-line',editor:'textarea',ready:'.g-actions .g-gold[aria-disabled=false]'})){
        const el=document.querySelector(s)
        if(!window.marks[name]&&el&&el.getBoundingClientRect().width&&!el.disabled)window.marks[name]=Math.round(performance.now()-(window.since||0))
      }
    }
    new MutationObserver(check).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-disabled']})
  })
  const resources=async()=>p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.startsWith(location.origin)).map(r=>({url:new URL(r.name).pathname,bytes:r.transferSize,raw:r.decodedBodySize})))
  await go(p,'')
  await wait(p,'.g-start')
  await p.waitForLoadState('networkidle')
  const home=await p.evaluate(()=>marks)
  const homeFiles=await resources()
  const files=[...new Set(['/index.html',...homeFiles.map(f=>f.url)])].filter(n=>fs.existsSync(path.join(dist,n)))
  const bytes=re=>files.filter(n=>re.test(n)).reduce((s,n)=>s+fs.statSync(path.join(dist,n)).size,0)
  const shell=bytes(/\.(?:css|js|html)$/)
  const total=bytes(/./)
  assert.ok(!files.some(n=>n.endsWith('.wasm')||n.includes('worker-')))
  if(mobile)assert.ok(!files.some(n=>n.endsWith('.woff2')||/\/guild\/[^/]+webp/.test(n)),files.join(','))
  await go(p,'/map/1')
  await btn(p,'Enter trial').waitFor()
  const enter=async()=>{
    await p.evaluate(()=>{
      window.marks={}
      window.since=performance.now()
      document.querySelector('.g-level-card .g-dark').click()
    })
    await ready(p)
    return p.evaluate(()=>marks)
  }
  const map=await enter()
  await go(p,'/map/1')
  await btn(p,'Enter trial').waitFor()
  const warm=await enter()
  await c.send('Network.clearBrowserCache')
  await p.goto('about:blank')
  await go(p,'/trial/1')
  await ready(p)
  const direct=await p.evaluate(()=>marks)
  const trialFiles=await resources()
  await close(p)
  return {mobile,index,home,map,warm,direct,shell,total,homeFiles,trialFiles}
}
async function performanceTest(){
  const runs=[],summary={}
  for(const mobile of [false,true]){
    const batch=[]
    for(let i=0;i<10;i++){
      const r=await timingSample(mobile,i)
      batch.push(r)
      runs.push(r)
      file('timings-raw',runs)
      console.log(mobile?'mobile':'desktop',i,r.home.play,r.map.ready,r.direct.ready,r.warm.ready,r.shell,r.total)
    }
    const stats=summary[mobile?'mobile':'desktop']={}
    for(const k of ['home','map','direct','warm'])for(const name of Object.keys(batch[0][k])){
      const list=batch.map(item=>item[k][name]).sort((a,b)=>a-b)
      stats[k+'.'+name]={p75:list[7],max:list[9]}
    }
    file('timings',summary)
  }
}

async function layouts(){
  const rows=[]
  for(const [name,width,height] of [['wide',1440,900],['tablet',1024,768],['phone',390,844],['narrow',320,640],['zoom',720,450],['gray',1440,900],['forced',390,844]]){
    const p=await open({viewport:{width,height},deviceScaleFactor:name==='zoom'?2:1,forcedColors:name==='forced'?'active':'none'})
    const screen=async(id)=>{
      await p.evaluate(()=>document.fonts.ready)
      await p.waitForTimeout(130)
      const data=await p.evaluate(()=>{
        const overflow=document.documentElement.scrollWidth-innerWidth
        const errors=[]
        const rgb=color=>color.match(/[\d.]+/g).map(Number)
        const luminance=color=>rgb(color).slice(0,3).map(x=>x/255).reduce((s,c,i)=>s+(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)*[.2126,.7152,.0722][i],0)
        for(const el of document.querySelectorAll('.guild *')){
          if(!el.getClientRects().length||!Array.from(el.childNodes).some(t=>t.nodeType===3&&t.nodeValue.trim()))continue
          const style=getComputedStyle(el)
          if(style.visibility==='hidden'||el.closest('.g-sr,.g-source-mark,svg,.g-lines,.g-skip'))continue
          for(let parent=el;parent;parent=parent.parentElement){
            const cs=getComputedStyle(parent)
            if(cs.backgroundImage!=='none'&&!parent.matches('.g-paper'))break
            if(rgb(cs.backgroundColor).length!==3)continue
            const a=luminance(style.color),b=luminance(cs.backgroundColor)
            const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
            if(ratio<4.5)errors.push([el.className,el.innerText.slice(0,14),style.color,cs.backgroundColor,+ratio.toFixed(2)])
            break
          }
        }
        const files=performance.getEntriesByType('resource').filter(r=>r.name.endsWith('webp')).map(r=>new URL(r.name).pathname)
        return {overflow,errors,files,columns:document.querySelector('.g-station')&&getComputedStyle(document.querySelector('.g-station')).gridTemplateColumns}
      })
      rows.push({name,id,...data})
      const phoneEditor=id==='trial'&&width<=760
      if(phoneEditor)await editor(p).evaluate(el=>el.scrollIntoView({block:'center'}))
      await p.screenshot({path:path.join(out,name+'-'+id+'.png'),fullPage:id!=='reward'&&!phoneEditor})
    }
    await go(p,'')
    if(name==='gray')await p.addStyleTag({content:'html{filter:grayscale(1)}'})
    await screen('cover')
    const runes=p.locator('.g-sigils button')
    assert.equal(await runes.count(),6)
    for(let i=0;i<6;i++){
      const item=runes.nth(i)
      await item.focus()
      assert.ok((await read(p,'.g-sigil-info')).includes((await item.getAttribute('aria-label')).split(' ').at(-1)))
    }
    await go(p,'/map/1')
    await wait(p,'.g-node')
    await screen('map')
    if(width<=760){
      const bounds=await p.evaluate(()=>{
        const y=Array.from(document.querySelectorAll('.g-node')).map(e=>e.getBoundingClientRect().top+e.offsetHeight/2)
        return [Math.min(...y.slice(1).map((v,i)=>v-y[i])),document.querySelector('.g-level-card').offsetHeight/innerHeight]
      })
      assert.ok(bounds[0]>=76&&bounds[1]<=.465,name+' '+JSON.stringify(bounds))
    }
    await p.locator('[data-node="0"]').focus()
    await p.keyboard.press('ArrowRight')
    assert.equal(await p.locator('.g-node:focus').getAttribute('data-node'),'1')
    await p.keyboard.press('ArrowLeft')
    await p.keyboard.press('Enter')
    await ready(p)
    await write(p,first)
    await screen('trial')
    await btn(p,'Cast').click()
    await wait(p,'.g-reward')
    await screen('reward')
    await p.getByRole('link',{name:'Open Grimoire'}).click()
    await wait(p,'.g-collector')
    await screen('book')
    await go(p,'/journal')
    await wait(p,'.g-profile')
    await screen('journal')
    file('layouts',rows)
    if(width<=430)assert.ok(rows.slice(-6).every(r=>r.files.every(f=>f.includes('/guild/compact/'))))
    await close(p)
    console.log('Q11',name,rows.slice(-6).map(r=>r.overflow+'/'+r.errors.length).join(' '))
  }
  assert.deepEqual(rows.filter(r=>r.overflow||r.errors.length),[])
}
async function teach(){
 const p=await open({}, {}, 10)
 await go(p,'/map/1')
 await p.locator('[data-node="0"]').focus()
 await p.keyboard.press('ArrowRight')
 await p.keyboard.press('Enter')
 await ready(p)
 await p.goBack()
 await wait(p,'[data-node="1"][aria-pressed=true]')
 await go(p,'/trial/2')
 await write(p,'SELECT name,rank FROM villagers WHERE rank > 3')
 await btn(p,'Cast').click()
 for(const name of ['Next difference','Previous difference']){
   await btn(p,name).click()
   assert.match(await read(p,'.g-results [aria-current=true]:focus'),/Noah/)
 }
 await go(p,'/trial/5')
 const sql="SELECT v.name AS hero, 'WHERE' AS note FROM villagers AS v JOIN crystals AS c\nON v.id=c.owner WHERE c.power >= 0 ORDER BY c.id"
 await write(p,sql)
 const part=k=>p.locator('[data-part="'+k+'"]')
 assert.equal(await part('WHERE').count(),1)
 for (const [word,expected] of [['WHERE','WHERE c.power >= 0'],['JOIN','JOIN crystals'],['ON','ON v.id=c.owner'],['AS','AS hero, \'WHERE\'']]){
   await part(word).first().click()
   const got=await editor(p).evaluate(t=>t.value.slice(t.selectionStart,t.selectionEnd))
   if(word==='AS')assert.equal(got,'AS hero')
   else assert.equal(got,expected)
 }
 await editor(p).evaluate(t=>{const pos=t.value.indexOf('c.owner');t.setSelectionRange(pos,pos)})
 await p.keyboard.press('ArrowRight')
 await wait(p,'[data-part=ON].current')
 await wait(p,'[data-part=JOIN].related')
 await part('WHERE').scrollIntoViewIfNeeded()
 const box=await part('WHERE').boundingBox()
 await p.context().grantPermissions(['clipboard-read','clipboard-write'])
 await p.mouse.move(box.x+1,box.y+box.height/2)
 await p.mouse.down()
 await p.mouse.move(box.x+85,box.y+box.height/2,{steps:10})
 await p.mouse.up()
 assert.match(await p.evaluate(()=>String(getSelection())),/WHERE/i,'mirror drag did not select text')
 await p.keyboard.press('Control+c')
 assert.match(await p.evaluate(()=>navigator.clipboard.readText()),/WHERE/i,'mirror drag did not select the keyword')
 assert.equal(await p.locator('textarea:focus').count(),0)
 await p.mouse.click(10,10)
 await write(p,"SELECT name FROM villagers WHERE id IN (SELECT owner FROM crystals WHERE power > 3)")
 assert.equal(await p.locator('[data-part=WHERE][data-depth="1"]').count(),1)
 await editor(p).fill('【Reveal】name')
 await wait(p,'.g-ghost')
 await btn(p,'Copy SQL').click()
 assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),'SELECT name')
 await p.locator('.g-template-link').click()
 await btn(p,'Cancel').click()
 assert.equal(await editor(p).inputValue(),'【Reveal】name')
 await p.locator('.g-template-link').click()
 await btn(p,'Insert slot').click()
 assert.match(await editor(p).inputValue(),/【Trace】/)
 await btn(p,'Undo slot').click()
 assert.equal(await editor(p).inputValue(),'【Reveal】name')
 await go(p,'/trial/4')
 const q='SELECT DISTINCT role FROM villagers ORDER BY role'
 await write(p,q)
 await btn(p,'Insights').click()
 const order=await p.locator('.g-playback button').allInnerTexts()
 assert.deepEqual(order,['1 FROM','2 SELECT','3 DISTINCT','4 ORDER BY'])
 await btn(p,'Step through').click()
 await p.locator('.g-playback button').nth(2).click()
 assert.match(await read(p,'.g-diagnostics'),/Clarify/)
 await p.locator('.g-deck a').click()
 await p.locator('.g-collector').click()
 await btn(p,'Next').click()
 await p.locator('.g-reading .g-back').click()
 assert.equal(await editor(p).inputValue(),q)
 await go(p,'/trial/11')
 await wait(p,'[data-slot=WHERE][data-state=Unsafe]')
 await write(p,'DELETE FROM crystals WHERE power=0')
 await btn(p,'Test').click()
 await wait(p,'.g-results')
 assert.match(await read(p,'.g-results'),/Removed id 4/)
 await close(p)
 console.log('Q12 · exact spans, nesting, quoted WHERE, drag, clipboard, undo, DISTINCT, return and DELETE passed')
}
// Capture the rendered browser frames. Replay the timestamped frames locally without external codecs.
async function recording(p,name){
  const session=await p.context().newCDPSession(p)
  const frames=[]
  session.on('Page.screencastFrame',async evt=>{
    frames.push([Date.now(),evt.data])
    await session.send('Page.screencastFrameAck',{sessionId:evt.sessionId}).catch(()=>{})
  })
  await session.send('Page.startScreencast',{format:'jpeg',quality:80,maxWidth:1050,maxHeight:670})
  return async()=>{
    await session.send('Page.stopScreencast')
    await session.detach()
    assert.ok(frames.length>=3)
    const replay='<!doctype html><html lang="zh"><meta charset="utf-8"><title>施法实录 · '+name+'</title><style>body{margin:0;background:#14191f;color:#fff;text-align:center;font:16px system-ui}img{display:block;max-width:100%;max-height:88vh;margin:0 auto}button{padding:10px 18px}input{width:50%}</style><img alt="浏览器逐帧记录"><button>重新播放</button><input type="range" aria-label="时间" min="0"><output></output><script>const f='+JSON.stringify(frames.map(([t,s])=>[t-frames[0][0],s]))+';const img=document.querySelector("img"),bar=document.querySelector("input"),o=document.querySelector("output");bar.max=f.at(-1)[0];let raf;function show(t){img.src="data:image/jpeg;base64,"+f.findLast(e=>e[0]<=t)[1];o.value=Math.round(t)+" ms";bar.value=t}function play(){cancelAnimationFrame(raf);let start=performance.now();function step(){const t=Math.min(+bar.max,performance.now()-start);show(t);if(t<+bar.max)raf=requestAnimationFrame(step)}step()}bar.oninput=()=>{cancelAnimationFrame(raf);show(+bar.value)};document.querySelector("button").onclick=play;play()</script></html>'
    fs.writeFileSync(path.join(out,name+'.html'),replay)
    const player=await browser.newPage()
    await player.setContent(replay)
    await player.locator('button').click()
    await player.locator('input').press('End')
    await player.locator('img').evaluate(img=>img.decode())
    assert.ok(await player.locator('img').evaluate(img=>img.naturalWidth>0))
    await player.close()
  }
}
async function observe(p,delay){
  await p.addInitScript(ms=>{
    window.log=[]
    window.count=0
    window.events=[]
    window.Worker=class extends Worker{
      postMessage(m){
        if(m.mode==='cast'){
          window.startTime=performance.now()
          window.count++
          const next=this.onmessage
          this.onmessage=e=>{
            window.setTimeout(()=>{
              const t=performance.now()-startTime
              window.log.push(['reply',Math.round(t),e.data.pass])
              next(e)
            },Math.max(0,ms-(performance.now()-startTime)))
          }
        }
        super.postMessage(m)
      }
    }
    // Web Audio exposes 440 Hz until the schedule actually runs. Observe the scheduled pitch.
    const scheduled=new WeakMap()
    const set=AudioParam.prototype.setValueAtTime
    AudioParam.prototype.setValueAtTime=function(value,at){
      scheduled.set(this,value)
      return set.call(this,value,at)
    }
    const old=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...args){
      window.events.push([window.startTime?Math.round(performance.now()-window.startTime):null,scheduled.get(this.frequency)??this.frequency.value])
      return old.apply(this,args)
    }
    let prev=''
    new MutationObserver(()=>{
      const root=document.querySelector('.g-trial-wrap')
      if(!window.startTime||!root)return
      const state=document.querySelector('dialog.g-reward')?'reward':root.dataset.phase
      if(state!==prev){
        window.log.push([state,Math.round(performance.now()-startTime),document.querySelector('.g-enemy progress')?.value,document.querySelectorAll('.g-burst i').length])
        prev=state
      }
    }).observe(document,{childList:true,attributes:true,subtree:true,attributeFilter:['data-phase']})
  },delay)
}
async function timeline(){
  const summaries=[]
  for(const [delay,kind] of [[180,'fast'],[980,'slow'],[980,'wrong'],[980,'early-skip'],[180,'late-skip'],[3100,'timeout'],[980,'hide']]){
    const p=await open({reducedMotion:'no-preference'},{sound:true})
    await observe(p,delay)
    await go(p,'/trial/1')
    if(kind==='wrong')await ready(p)
    else await write(p,first)
    const save=['slow','early-skip','late-skip'].includes(kind)?await recording(p,kind):null
    await btn(p,'Cast').click()
    if(kind==='early-skip'){
      await btn(p,'Skip animation').click()
      await p.waitForTimeout(300)
      assert.equal(await p.locator('dialog.g-reward').count(),0)
    }
    if(kind==='late-skip'){
      await wait(p,'.g-arrival')
      await btn(p,'Skip animation').click()
    }
    if(kind==='hide')await p.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true})
      document.dispatchEvent(new Event('visibilitychange'))
    })
    if(kind==='wrong')await wait(p,'.g-results')
    else if(kind==='timeout'){
      await btn(p,'Reload and check').waitFor()
      await p.waitForTimeout(820)
    }else await wait(p,'.g-reward')
    await p.waitForTimeout(240)
    if(kind==='hide'){
      await p.evaluate(()=>{
        delete document.hidden
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await p.waitForTimeout(180)
    }
    const data=await p.evaluate(k=>({log,events,count,record:JSON.parse(localStorage[k]).stats.SELECT}),urlKey)
    if(save)await save()
    summaries.push({delay,kind,...data})
    file('timeline',summaries)
    const at=stage=>data.log.find(x=>x[0]===stage)?.[1]
    console.log(kind,JSON.stringify(data.log))
    assert.equal(data.count,1)
    const released=data.events.filter(([t,hz])=>t!==null&&hz===523)
    if(['fast','slow','late-skip'].includes(kind)){
      assert.ok(released.length>0,'missing SELECT release')
      assert.ok(released.every(([t])=>t>=at('reply')),'premature release')
    }else assert.deepEqual(released,[])
    assert.ok(data.log.every(([event,t,hp,n])=>t>=at('reply')||event==='reply'||(hp===1&&n===0)))
    if(kind==='wrong'||kind==='timeout'){
      assert.equal(at('reward'),undefined)
      assert.equal(at('release'),undefined)
      assert.equal(data.record?.passes||0,0)
    }else{
      assert.equal(data.record.passes,1)
      assert.ok(at('reward')>=at('reply'))
      if(kind==='slow'||kind==='fast'){
        assert.ok(at('release')>=Math.max(380,at('reply')-1))
        assert.ok(Math.abs(at('reward')-(Math.max(400,at('reply'))+1100))<110)
      }
      if(kind==='early-skip'||kind==='hide')assert.equal(at('release'),undefined)
    }
    await close(p)
  }
}
async function openingTest(){
  const p=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference'})
  await observe(p,0)
  await p.addInitScript(()=>{
    window.endedTones=0
    const start=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...args){
      this.addEventListener('ended',()=>window.endedTones++)
      return start.apply(this,args)
    }
  })
  const count=()=>p.evaluate(()=>events.length)
  await go(p,'')
  await btn(p,'Sound On').waitFor()
  assert.equal(await count(),0)
  await p.locator('h1').tap()
  // Wait for the real last note. An active voice masks a second request.
  await p.waitForFunction(()=>endedTones===15)
  await btn(p,'Open the Grimoire').tap()
  await btn(p,'Next page').waitFor()
  assert.equal(await count(),15,'opening repeated after the last note')
  await btn(p,'Next page').tap()
  await btn(p,'Next page').tap()
  await btn(p,'Explore the Star Map').tap()
  await btn(p,'Enter trial').waitFor()
  assert.ok(await count()<=16,'only a map ambience tone may follow the opening')
  await go(p,'')
  await p.reload()
  await btn(p,'Continue').waitFor()
  assert.equal(await count(),0)
  await btn(p,'Continue').tap()
  await btn(p,'Enter trial').waitFor()
  assert.equal(await count(),15,'direct entry must still start the opening once')
  await close(p)
  console.log('Opening: delayed open, prologue, map, direct continue OK')
}
async function audioTest(){
  await openingTest()
  const p=await open({reducedMotion:'no-preference'})
  await observe(p,0)
  await go(p,'')
  assert.equal(await p.evaluate(()=>events.length),0)
  const enabled=btn(p,'Sound On')
  assert.equal(await enabled.getAttribute('aria-pressed'),'true')
  assert.equal(await enabled.innerText(),'Sound On')
  await p.locator('h1').click()
  await p.waitForFunction(()=>events.some(([,hz])=>Math.abs(hz-587.33)<.1))
  const openingCount=await p.evaluate(()=>events.length)
  assert.equal(openingCount,20) // Wood click, 14 melody notes, 5 bass notes.
  await btn(p,'Settings').click()
  const slider=p.getByRole('slider')
  assert.equal(await slider.inputValue(),'60')
  await slider.press('ArrowRight')
  assert.equal(await slider.inputValue(),'61')
  assert.equal(await p.evaluate(()=>events.length),openingCount)
  const check=async text=>p.getByRole('checkbox',{name:text}).click()
  await check('Spells and feedback')
  await check('Ambience')
  await check('Typing and interface')
  await p.keyboard.press('Escape')
  await go(p,'/trial/1')
  await ready(p)
  const initial=await p.evaluate(()=>events.length)
  await write(p,first)
  await btn(p,'Cast').click()
  await wait(p,'.g-reward')
  assert.equal(await p.evaluate(()=>events.length),initial)
  await p.keyboard.press('Escape')
  await btn(p,'Settings').click()
  await check('Spells and feedback')
  await check('Reduce motion')
  await p.keyboard.press('Escape')
  await write(p,first+';')
  await btn(p,'Cast').click()
  await wait(p,'.g-reward')
  assert.equal(await p.evaluate(()=>events.length),initial+1)
  await p.keyboard.press('Escape')
  await btn(p,'Sound On').click()
  assert.equal(await btn(p,'Sound Off').getAttribute('aria-pressed'),'false')
  const ts=require('typescript')
  const source=ts.transpileModule(fs.readFileSync('src/guild/sound.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
  await p.addScriptTag({content:'window.soundLib={};(function(exports){'+source+'})(window.soundLib)'})
  const result=await p.evaluate(async()=>{
    const {mixer,score,audioEvents}=window.soundLib
    const report={events:Object.keys(audioEvents),eventPeaks:{},notes:{},opening:[]}
    for(const mobile of [false,true]){
      const ctx=new OfflineAudioContext(1,48000*9,48000)
      const output=mixer(ctx)
      output.ambience('enter',undefined,100,mobile)
      const data=(await ctx.startRendering()).getChannelData(0)
      const peak=part=>part.reduce((a,v)=>Math.max(a,Math.abs(v)),0)
      let energy=0,max=0
      const windowSize=19200
      for(let i=0;i<data.length;i++){
        energy+=data[i]**2-(i>=windowSize?data[i-windowSize]**2:0)
        max=Math.max(max,energy/windowSize)
      }
      report.opening.push({mobile,peakDb:20*Math.log10(peak(data)),rms400Db:10*Math.log10(max),
        latePeak:peak(data.subarray(48000*6,48000*7)),tail:peak(data.subarray(48000*8))})
    }
    for(const [name,group] of Object.entries(audioEvents)){
      const ctx=new OfflineAudioContext(1,48000,48000)
      const output=mixer(ctx)
      const notes=score(name,name==='release'?'SELECT':0)
      if(group)output.play(group,notes,40,0)
      const data=(await ctx.startRendering()).getChannelData(0)
      report.eventPeaks[name]=data.reduce((peak,v)=>Math.max(peak,Math.abs(v)),0)
    }
    const ctx=new OfflineAudioContext(1,48000,48000)
    const output=mixer(ctx)
    const paused=ctx.suspend(.08)
    output.play('spell',score('release','SELECT'),100,0)
    const rendering=ctx.startRendering()
    await paused
    const mark=ctx.currentTime
    output.stop('spell')
    await ctx.resume()
    const samples=(await rendering).getChannelData(0)
    report.peakAfterMute=samples.slice(Math.ceil((mark+.015)*48000)).reduce((a,v)=>Math.max(a,Math.abs(v)),0)
    for(const key of ['SELECT','INSERT','UPDATE','DELETE','CREATE','DROP','error','lock','timeout']){
      const ctx=new OfflineAudioContext(1,48000*2,48000)
      const output=mixer(ctx)
      const good=key===key.toUpperCase()
      const events=good?[['release',key,0],['hit',0,.25],['star',0,.55],['star',1,.62],['upgrade',0,.69],['scroll',0,.9]]:[[key,0,0]]
      for(const [name,variant,offset] of events)output.play('spell',score(name,variant),100,offset)
      const buf=await ctx.startRendering()
      const data=buf.getChannelData(0)
      let peak=0,max=0,windowSum=0,n=19200
      for(let i=0;i<data.length;i++){
        peak=Math.max(peak,Math.abs(data[i]))
        windowSum+=data[i]**2-(i<n?0:data[i-n]**2)
        max=Math.max(max,windowSum/n)
      }
      report.notes[key]={peakDb:+(20*Math.log10(peak)).toFixed(2),rms400Db:+(10*Math.log10(max)).toFixed(2)}
    }
    return report
  })
  file('audio',result)
  assert.equal(result.events.length,20)
  for(const part of result.opening){
    assert.ok(part.peakDb<=-30 && part.rms400Db<=-36)
    assert.ok(part.latePeak>0.01)
    assert.equal(part.tail,0)
  }
  assert.deepEqual(result.events.filter(k=>!result.eventPeaks[k]),['typing','waiting'])
  assert.ok(result.peakAfterMute<1e-5)
  const good=Object.entries(result.notes).filter(([k])=>k===k.toUpperCase()).map(([,v])=>v)
  const bad=['error','timeout','lock'].map(k=>result.notes[k])
  assert.ok(good.every(i=>i.peakDb<=-14))
  assert.ok(bad.every(i=>i.peakDb<=-20))
  assert.ok(Math.min(...good.map(i=>i.rms400Db))-Math.max(...bad.map(i=>i.rms400Db))>=6)
  console.log('Q14 · real mixer',JSON.stringify(result.notes))
  await close(p)
  const plain=await open()
  await plain.addInitScript(()=>{window.AudioContext=undefined})
  await plain.route(/\.(webp|woff2|svg)$/,route=>route.abort())
  await go(plain,'')
  await plain.keyboard.press('Tab')
  await plain.getByText('Audio unavailable. All cues are also shown as text.').waitFor()
  await go(plain,'/trial/1')
  await write(plain,first)
  await btn(plain,'Cast').click()
  await wait(plain,'.g-reward')
  assert.match(await read(plain,'.g-reward'),/This run 3\/3/)
  await close(plain)
  console.log('Q14 · 20 events rendered, mute within 15ms, no audio context or imagery fallback passed')
}
async function stress(){
  const samples=[]
  for(const size of [{width:1440,height:900},{width:360,height:800}]){
    const p=await open({viewport:size,reducedMotion:'no-preference'})
    await observe(p,1)
    await go(p,'/trial/1')
    await write(p,first)
    await p.evaluate(()=>{
      window.deltas=[]
      window.origRAF=window.requestAnimationFrame.bind(window)
      let prev=0
      const tick=t=>{
        if(prev)deltas.push(t-prev)
        prev=t
        if(!document.querySelector('.g-reward'))origRAF(tick)
      }
      origRAF(tick)
    })
    await btn(p,'Cast').click()
    await wait(p,'.g-reward')
    const frameData=await p.evaluate(()=>({fps:+(1000*deltas.length/deltas.reduce((a,b)=>a+b,0)).toFixed(2),maxFrame:+Math.max(...deltas).toFixed(1),log}))
    await p.keyboard.press('Escape')
    await editor(p).fill('SELECT * FROM villagers')
    await ready(p)
    await p.evaluate(()=>{
      const raf=window.requestAnimationFrame
      let time=performance.now()
      window.requestAnimationFrame=fn=>raf(()=>fn(time+=64))
    })
    for(let i=0;i<2;i++){
      await write(p,first+' '.repeat(i+1))
      await btn(p,'Cast').click()
      await wait(p,'.g-reward')
      await p.keyboard.press('Escape')
    }
    await wait(p,'.guild.g-lite')
    await p.evaluate(()=>{window.requestAnimationFrame=window.origRAF})
    for(let i=0;i<20;i++){
      await write(p,'SELECT * FROM villagers'+' '.repeat(i+1))
      await btn(p,i%2?'Test':'Cast').click()
      await wait(p,'.g-results')
    }
    const check=()=>p.evaluate(k=>({casts:window.count,checks:JSON.parse(localStorage[k]).stats.SELECT.casts,
      loops:document.getAnimations().length,particles:document.querySelectorAll('canvas,.g-burst i').length,
      status:document.querySelector('.g-write [role=status]').textContent}),urlKey)
    await p.waitForTimeout(500)
    const before=await check()
    await p.waitForTimeout(10020)
    const after=await check()
    assert.deepEqual(after,before)
    assert.deepEqual([after.casts,after.checks,after.loops,after.particles],[13,13,0,0])
    samples.push({size,frameData,before,after})
    file('stress',samples)
    console.log('Q15',size.width,frameData.fps,'fps; dropped frames → Lite FX; 20 requests + 10s idle clean')
    await close(p)
  }
}
async function main(){
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  base='http://127.0.0.1:'+server.address().port+'/'
  try {
    browser=await chromium.launch({channel:'chrome',headless:true})
    await shape()
    for(const part of pages){
      if(part==='perf')await performanceTest()
      if(part==='layout')await layouts()
      if(part==='teach')await teach()
      if(part==='time')await timeline()
      if(part==='audio')await audioTest()
      if(part==='stress')await stress()
    }
    assert.deepEqual(issues,[])
  }catch(error){
    for(const ctx of browser?.contexts()||[])for(const p of ctx.pages()){
      console.error(p.url(), (await read(p,'body')).slice(-340))
      await p.screenshot({path:path.join(out,'failure.png'),fullPage:true})
    }
    throw error
  }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
