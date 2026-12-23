// Development checks run in fresh Chrome contexts, with every asset served from the M2 build.
const {chromium} = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const root = path.resolve(process.env.GUILD_DIST || 'tmp/guild-m2-final-dist/dist')
const out = path.resolve(process.env.GUILD_OUTPUT || 'outputs/guild-m2')
const shots = path.join(out,'screenshots')
fs.mkdirSync(shots,{recursive:true})
const base = 'https://m2.test/'
const issues = []
const checks = []
const localEngine = new Set()
const key = 'data-kingdom.v1'
const button = (p,name) => p.getByRole('button',{name,exact:true})
const editor = p => p.locator('textarea')
const ready = p => p.locator('.g-actions .g-gold[aria-disabled=false]').waitFor()
const shot = async(p,name) => {
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({path:path.join(shots,name+'.png'),animations:'disabled'})
}
async function open(browser,width,height,route='#/guild') {
  const p = await browser.newPage({viewport:{width,height},hasTouch:width<800,reducedMotion:width===1440?'no-preference':'reduce'})
  p.setDefaultTimeout(6500)
  p.on('pageerror',e=>issues.push(e.message))
  p.on('console',msg=>{if(['error','warning'].includes(msg.type()))issues.push(msg.text())})
  await p.route('**/*',route=>{
    const u = new URL(route.request().url())
    const file = path.resolve(root, '.'+(u.pathname==='/'?'/index.html':u.pathname))
    if (u.origin+'/'!==base || !file.startsWith(root+path.sep) || !fs.existsSync(file)) {
      issues.push(u.href)
      return route.abort()
    }
    if (/sql\.worker-.*\.js$|\.wasm$/.test(file)) localEngine.add(path.basename(file))
    return route.fulfill({path:file,contentType:file.endsWith('.wasm')?'application/wasm':undefined})
  })
  await p.goto(base+route)
  return p
}

const save = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
const first = '【Reveal】name\n【Trace】villagers'
const starter = first.replace('name', '*')
async function write(p, input) {
  await editor(p).fill(input)
  await ready(p)
}

async function journey(browser, width, height) {
  const p = await open(browser, width, height)
  const mobile = width <= 760
  const capture = [1440,360].includes(width)
  const layout = async () => {
    const metrics = await p.evaluate(()=>{
      const actions = document.querySelector('.g-actions')
      return [document.documentElement.scrollWidth - innerWidth, actions.getBoundingClientRect().bottom]
    })
    assert.ok(metrics[0] <= 0, width + ' horizontal overflow')
    if (mobile) assert.ok(metrics[1] <= height, width + ' clipped actions')
  }
  await button(p,'Open the Grimoire').click()
  await button(p,'Skip prologue').click()
  await p.locator('.chosen[data-node="0"]').waitFor()
  assert.equal(p.url(),base+'#/guild/map/1')
  assert.equal(await p.locator('.sealed').count(),11)
  await button(p,'Enter trial').click()
  await ready(p)
  assert.equal(p.url(),base+'#/guild/trial/1')
  assert.equal(await editor(p).inputValue(),starter)
  assert.equal(await p.locator('.g-orbit [data-state=Ready]').count(),2)
  assert.equal(await p.locator('.g-mirror pre').textContent(),'SELECT *\nFROM villagers')
  assert.match(await p.locator('#cast-status').innerText(),/Caution/)
  await layout()
  if (mobile) {
    const sizes = await p.locator('.g-actions button').evaluateAll(buttons=>buttons.map(b=>[b.offsetWidth,b.offsetHeight]))
    assert.deepEqual(sizes,Array(2).fill([Math.round((width-36)/2),48]))
    await button(p,'Hints').click()
    await p.locator('.g-hints button').first().waitFor()
    await button(p,'Hints').click()
    await p.locator('.g-quest summary').click()
    await p.locator('.g-schema').waitFor()
    await p.locator('.g-quest summary').click()
    await button(p,'Cards').click()
    await p.locator('.g-row-cards').waitFor()
    await button(p,'Mirror').click()
  }
  if (capture) await shot(p,'01-workbench-'+width)
  await button(p,'Test').click()
  await p.locator('.g-results').waitFor()
  assert.match(await p.locator('.g-results').innerText(),/Test run · Unscored/)
  assert.equal(await p.locator('.g-grid tbody tr').count(),5)
  assert.equal(await p.locator('.g-grid thead th').count(),4)
  assert.equal(await p.locator('.g-comparison').count(),0)
  assert.equal((await save(p)).drafts[0]?.fails ?? 0,0)
  assert.equal((await save(p)).best[0],0)
  if (mobile) await p.waitForFunction(()=>document.querySelector('.g-results').getBoundingClientRect().top<innerHeight-64)
  if (capture) await shot(p,'02-test-'+width)

  await button(p,'Cast').click()
  await p.locator('.g-comparison').waitFor()
  assert.equal(await p.locator('th.diff').count(),3)
  assert.match(await p.locator('.g-results').innerText(),/Extra columns: id, role, rank/)
  assert.equal((await save(p)).drafts[0].fails,1)
  assert.equal((await save(p)).best[0],0)
  await layout()
  if (capture) await shot(p,'03-difference-'+width)
  await button(p,'Back to editor').click()
  assert.equal(await p.locator('textarea:focus').count(),1)
  await write(p,first)
  assert.equal(await p.locator('.g-mirror pre').textContent(),'SELECT name\nFROM villagers')
  assert.doesNotMatch(await p.locator('#cast-status').innerText(),/Caution/)
  await button(p,'Test').click()
  await p.getByRole('table',{name:/Actual result, 5 rows, 1 column/}).waitFor()
  assert.equal((await save(p)).best[0],0)
  if (width===1024) await editor(p).press('Control+Enter')
  else await button(p,'Cast').click()
  await p.locator('.g-reward').waitFor()
  assert.match(await p.locator('#reward-summary').innerText(),/Best 3\/3 · XP \+60/)
  assert.equal((await save(p)).stats.SELECT.passes,1)
  if (capture) await shot(p,'04-reward-'+width)
  await button(p,'Continue').click()
  await p.locator('.chosen[data-node="1"]').waitFor()
  assert.equal(p.url(),base+'#/guild/map/2')
  await p.reload()
  await p.locator('.chosen[data-node="1"]').waitFor()
  assert.equal(await p.locator('.g-node.done').count(),1)
  assert.equal(await p.locator('.sealed').count(),10)
  const state = await save(p)
  assert.equal(state.best[0],3)
  assert.equal(state.best[1],0)
  assert.equal(state.drafts[0].input,first)
  assert.equal(state.drafts[0].fails,1)
  if (capture) await shot(p,'05-reload-'+width)
  await p.context().close()
  checks.push({width,height,trial:1,stars:3,xp:60,next:2,failedCasts:1})
  console.log('Passed home to restored map',width,height)
}

async function evidence(browser) {
  const p = await open(browser,1440,900,'#/guild/trial/1')
  await ready(p)
  for (const [sql, title, evidence] of [
    ['SELECT name FROM village','Unknown Source','“village”'],
    ['SELECT names FROM villagers','Unknown Inscription','“names”'],
    ['SELECT name, FROM villagers','Broken Spell','parse'],
    ['【Missing】name FROM villagers','Unknown Spell','brackets'],
    ['【Reveal】name;','Lost Source','requires FROM'],
  ]) {
    await editor(p).fill(sql)
    await button(p,'Find issue').click()
    const panel = p.locator('.g-diagnostics .g-problem')
    assert.ok((await panel.innerText()).includes(title),sql)
    assert.ok((await panel.innerText()).includes(evidence),sql)
    assert.ok(await panel.locator('p').count()>=3)
    assert.equal((await save(p)).drafts[0].fails,0)
    if (title==='Unknown Inscription') await shot(p,'06-insights')
  }
  await button(p,'Mirror').click()
  await p.locator('.g-ghost').waitFor()
  await button(p,'Insights').click()
  await button(p,'Preview slot').click()
  await button(p,'Insert slot').click()
  assert.match(await editor(p).inputValue(),/【Trace】 ;$/)
  await button(p,'Undo slot').click()
  assert.equal(await editor(p).inputValue(),'【Reveal】name;')
  await button(p,'Mirror').click()
  await write(p,'【Reveal】name【Trace】villagers【Ward】rank >= 3【Order】rank DESC')
  assert.equal(await p.locator('.g-orbit [data-state=Ready]').count(),4)
  assert.equal(await p.locator('.g-mirror pre').textContent(),'SELECT name FROM villagers WHERE rank >= 3 ORDER BY rank DESC')
  await button(p,'Cast').click()
  await p.locator('.g-comparison').waitFor()
  assert.match(await p.locator('.g-results').innerText(),/Missing rows: 2/)
  assert.equal(await p.locator('tr[data-difference="Missing"]').count(),2)
  await write(p,"SELECT NULL, '', 'NULL' FROM villagers LIMIT 1")
  await button(p,'Test').click()
  await p.locator('.g-grid').waitFor()
  assert.deepEqual(await p.locator('tbody td').allTextContents(),['NULL',"''","'NULL'"])
  await write(p,'SELECT a.name FROM villagers a, villagers b, villagers c, villagers d LIMIT 201')
  await button(p,'Cast').click()
  await p.locator('[data-explanation="RESULT_LIMIT"]').waitFor()
  assert.match(await p.locator('.g-problem').innerText(),/Too Many Rows/)
  assert.equal((await save(p)).drafts[0].fails,1)
  await button(p,'Reset').click()
  await button(p,'Reset this trial').click()
  await ready(p)
  assert.equal(await editor(p).inputValue(),starter)
  assert.equal((await save(p)).drafts[0].fails,0)
  await write(p,'SELECT name FROM villagers ORDER BY rank DESC')
  await button(p,'Cast').click()
  await p.locator('.g-reward').waitFor()
  await button(p,'Replay trial').click()
  await ready(p)
  assert.equal((await save(p)).best[0],3)
  assert.equal(await editor(p).inputValue(),starter)
  await p.context().close()
  checks.push({diagnostics:5,slotUndo:true,arcs:4,missingRows:2,limit:200,replay:true})
  console.log('Passed diagnostics, missing slot, evidence, row limit, reset and replay')
}

async function longLines(browser,width,height) {
  const p = await open(browser,width,height,'#/guild/trial/1')
  const sql = 'SELECT name FROM villagers WHERE rank >= 1 ORDER BY rank DESC, name ASC, id ASC'
  await ready(p)
  await write(p,sql)
  const area = editor(p)
  const box = p.locator('.g-textbox')
  const offsets = {}
  for (const step of ['start','middle','end','selection','multiline']) {
    if (step==='multiline') await write(p,'\n'.repeat(12)+sql)
    if (step==='start') {
      await area.press('Home')
      await area.evaluate(el=>{el.scrollLeft=0})
    } else if (step==='middle') await area.evaluate(el=>{el.scrollLeft=(el.scrollWidth-el.clientWidth)/2})
    else await area.press(({end:'End',selection:'Shift+Home',multiline:'Control+End'})[step])
    await p.waitForFunction(()=>{
      const el=document.querySelector('textarea')
      const pre=document.querySelector('.g-source-mark')
      const lines=document.querySelector('.g-lines')
      if (!pre) return false
      const shift=new DOMMatrix(getComputedStyle(pre).transform)
      return shift.m41===-el.scrollLeft && shift.m42===-el.scrollTop &&
        new DOMMatrix(getComputedStyle(lines).transform).m42===-el.scrollTop
    })
    const metrics = await box.evaluate(el=>{
      const a=el.querySelector('textarea')
      const pre=el.querySelector('.g-source-mark')
      const divider=el.querySelector('.g-lines span').getBoundingClientRect().right
      const row=el.querySelector('.g-lines .active span')
      return {left:a.scrollLeft,top:a.scrollTop,selection:a.value.slice(a.selectionStart,a.selectionEnd),
        row:row.textContent, gap:a.getBoundingClientRect().left-divider,
        clipped:pre.parentElement.getBoundingClientRect().left>=divider &&
          ['clip','hidden'].includes(getComputedStyle(pre.parentElement).overflowX),
        aligned:getComputedStyle(a).paddingLeft===getComputedStyle(pre).paddingLeft &&
          getComputedStyle(a).lineHeight===getComputedStyle(row).lineHeight}
    })
    await box.screenshot({path:path.join(shots,'gutter-'+width+'-'+step+'.png')})
    assert.equal(metrics.gap,0)
    assert.ok(metrics.clipped && metrics.aligned)
    assert.equal(metrics.row,step==='multiline'?'13':'1')
    if (step==='selection') assert.equal(metrics.selection,sql)
    if (step==='multiline') assert.ok(metrics.top>0 && metrics.left>0)
    offsets[step]=metrics.left
    if (step==='end'||step==='multiline') {
      const input=await area.inputValue()
      await button(p,'Test').click()
      await p.getByRole('table',{name:/Actual result, 5 rows, 1 column/}).waitFor()
      assert.equal(await area.inputValue(),input)
      if (width<=760) await button(p,'Mirror').click()
      await area.focus()
    }
  }
  assert.ok(offsets.start===0 && offsets.middle>0 && offsets.end>offsets.middle,JSON.stringify(offsets))
  checks.push({longLines:width,offsets,rows:5})
  await p.context().close()
}

async function timeouts(browser) {
  const p=await open(browser,360,800,'#/guild/trial/1')
  await ready(p)
  for (const [kind,sql] of [
    ['recursive','WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i < 100000000) SELECT sum(i) AS name FROM seq'],
    ['join','SELECT count(*) FROM villagers v'+Array.from({length:13},(_,i)=>' CROSS JOIN villagers v'+i).join('')],
  ]) {
    await write(p,sql)
    const before=(await save(p)).drafts[0]
    await button(p,'Cast').click()
    await p.locator('[data-explanation=QUERY_TIMEOUT]').waitFor()
    const panel=p.locator('.g-problem')
    const message=await panel.innerText()
    assert.match(message,/Mana Overload.*No failure recorded/)
    assert.match(message,/Your draft is safe/)
    assert.equal(await panel.locator('p').count(),3)
    assert.match(message,/timed out. No grade or failed attempt/)
    assert.equal(/JOIN/i.test(message),kind==='join')
    assert.equal(/recursion/i.test(message),kind==='recursive')
    await p.waitForFunction(()=>document.querySelector('.g-problem p:last-of-type').getBoundingClientRect().bottom<=document.querySelector('.g-actions').getBoundingClientRect().top)
    await shot(p,'timeout-'+kind)
    assert.deepEqual((await save(p)).drafts[0],before)
    assert.equal((await save(p)).best[0],0)
    await button(p,'Reload and check').click()
    await ready(p)
    assert.equal(await editor(p).inputValue(),sql)
    await write(p,first)
    await button(p,'Test').click()
    await p.getByRole('table',{name:/Actual result, 5 rows, 1 column/}).waitFor()
    assert.equal((await save(p)).drafts[0].fails,before.fails)
    checks.push({timeout:kind,draftPreserved:true,failedAttempts:before.fails,retryRows:5})
  }
  await p.context().close()
}

async function run(browser) {
  try {
    await longLines(browser,1440,900)
    await longLines(browser,360,800)
    await timeouts(browser)
    for (const [w,h] of [[1440,900],[1024,768],[320,640],[360,800],[390,844],[430,932],[667,375]]) {
      await journey(browser,w,h)
    }
    await evidence(browser)
    assert.ok([...localEngine].some(f=>f.endsWith('.wasm')))
    assert.ok([...localEngine].some(f=>f.startsWith('sql.worker-')))
    assert.deepEqual(issues,[])
  } catch(error) {
    issues.push(String(error))
    for (const context of browser.contexts()) for (const p of context.pages()) {
      console.error(p.url(),(await p.locator('body').innerText()).slice(-470))
      await shot(p,'debug')
    }
    throw error
  } finally {
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({
      browser:browser.version(),localEngine:[...localEngine],checks,issues,
    },null,2))
  }
}
async function main() {
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try {await run(browser)} finally {await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
