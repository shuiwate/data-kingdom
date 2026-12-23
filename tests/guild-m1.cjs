// Run against npm run build with Playwright + Chrome, just like the M0 browser suite.
// Isolated browser contexts. Only the legacy and all-clear cases below use simulated saves.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

const base = 'https://m1.test/'
const root = path.resolve(process.env.GUILD_DIST || 'dist')
const out = path.resolve(process.env.GUILD_OUTPUT || 'outputs/guild-m1')
const key = 'data-kingdom.v1'
const problems = []
const measurements = []
const button = (p, name) => p.getByRole('button', {name, exact:true})
const node = (p, level) => p.locator('[data-node="' + (level - 1) + '"]')
const selected = async (p, level) => {
  await p.locator('.chosen[data-node="' + (level - 1) + '"]').waitFor()
  assert.equal(p.url(), base + '#/guild/map/' + level)
}
const progress = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
const shot = async (p, name) => {
  await p.mouse.move(1, 1)
  await p.evaluate(() => document.fonts.ready)
  await p.waitForFunction(() => Array.from(document.images).every(img => img.complete))
  await p.screenshot({path:path.join(out, name + '.png'), fullPage:true, animations:'disabled'})
}
async function open(browser, {save, broken = false, width = 1440, height = 900, reducedMotion = 'no-preference'} = {}) {
  const p = await browser.newPage({viewport:{width,height}, reducedMotion, hasTouch:width < 500})
  p.setDefaultTimeout(7000)
  p.on('pageerror', error => problems.push(error.message))
  p.on('console', msg => { if (['error','warning'].includes(msg.type())) problems.push(msg.text()) })
  await p.route('**/*', route => {
    const url = new URL(route.request().url())
    const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    if (url.origin + '/' !== base || !file.startsWith(root + path.sep) || !fs.existsSync(file)) {
      problems.push(url.href)
      return route.abort()
    }
    // An undecodable image triggers the real img.onerror without a network failure.
    if (broken && file.endsWith('.webp')) return route.fulfill({body:'broken',contentType:'image/webp'})
    return route.fulfill({path:file,contentType:file.endsWith('.wasm') ? 'application/wasm' : undefined})
  })
  await p.addInitScript(([k, saved]) => {
    if (saved && !localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(saved))
    window.mapMotion = []
    document.addEventListener('animationstart', e => {
      if (['g-light-path','g-follow-path'].includes(e.animationName)) window.mapMotion.push(e.animationName)
    })
  },[key,save])
  await p.goto(base + '#/guild')
  await p.locator('.g-start').waitFor()
  return p
}

async function realPlay(browser) {
  const p = await open(browser)
  await shot(p,'01-home')
  await button(p,'How to Play').click()
  await button(p,'Got it').click()
  const runes = p.locator('.g-sigils button')
  for (let i = 0; i < 6; i++) {
    const rune = runes.nth(i)
    await rune.focus()
    const [name, keyword] = (await rune.getAttribute('aria-label')).split(' ')
    assert.ok((await p.locator('.g-sigil-info').innerText()).includes(name + ' · ' + keyword))
  }
  await runes.first().click()
  await p.mouse.move(1,1)
  assert.equal(await runes.first().getAttribute('aria-pressed'),'true')
  await p.keyboard.press('Escape')
  assert.equal(await runes.first().getAttribute('aria-pressed'),'false')
  await button(p,'Open the Grimoire').click()
  await p.keyboard.press('Escape')
  assert.equal((await progress(p)).started,false)
  await button(p,'Open the Grimoire').click()
  for (let i = 1; i <= 3; i++) {
    assert.match(await p.locator('dialog small').innerText(), new RegExp(i + ' / 3'))
    assert.ok(await button(p,'Skip prologue').isVisible())
    if (i < 3) await button(p,'Next page').click()
  }
  await shot(p,'02-prologue')
  await button(p,'Explore the Star Map').click()
  await selected(p,1)
  const before = await progress(p)
  assert.equal(before.started,true)
  assert.equal(await p.locator('.g-node').count(),12)
  assert.equal(await p.locator('.sealed').count(),11)
  assert.equal(await p.locator('.g-crown').count(),4)
  assert.equal(await p.locator('.g-track .lit').count(),0)
  await shot(p,'03-map')
  for (const [from,region,guard] of [[4,'Mistwood','Lantern Stag'],[7,'Starspire','Star Dragon'],[11,'The Void','Knight of the Broken Ring']]) {
    await node(p,from).click()
    await p.keyboard.press('ArrowRight')
    await selected(p,from+1)
    assert.equal(await p.locator('.g-atlas-header h1').innerText(),region)
    assert.ok((await p.locator('.g-level-card strong').innerText()).includes(guard))
    assert.ok((await p.locator('.g-reason').innerText()).includes(String(from).padStart(2,'0') + ' “'))
    await p.keyboard.press('Enter')
    await selected(p,from+1)
    assert.equal(await p.locator('.g-track .lit').count(),0)
    if (from === 11) await shot(p,'04-locked')
    await button(p,'View prior trial').click()
    await selected(p,from)
  }
  await button(p,'List').click()
  assert.equal(await p.locator('.g-as-list .g-node-name:visible').count(),12)
  await node(p,8).click()
  await selected(p,8)
  assert.equal(await p.locator('.chosen .g-node-name').evaluate(el => getComputedStyle(el).display),'grid')
  await shot(p,'05-list')
  await button(p,'Map').click()
  await selected(p,8)
  await button(p,'Current trial').click()
  await selected(p,1)
  assert.deepEqual(await progress(p),before)
  assert.equal(await p.evaluate(() => performance.getEntriesByType('resource')
    .some(e => /\/(Trial-|sql\.worker-|sql-wasm-)/i.test(e.name))),false)
  const answers=['SELECT name FROM villagers','SELECT name, rank FROM villagers WHERE rank >= 3']
  for (const i of [0,1,0]) {
    await node(p,i+1).click()
    await selected(p,i+1)
    await p.evaluate(() => { window.mapMotion = [] })
    await button(p,'Enter trial').click()
    await p.locator('textarea').fill(answers[i])
    await p.locator('.g-actions .g-gold[aria-disabled=false]').click()
    await p.locator('.g-reward').waitFor()
    await button(p,'Continue').click()
    await selected(p,i+2)
    await p.locator('.g-traveller').waitFor({state:'detached'})
    const replay = (await progress(p)).best[1] > 0 && i === 0
    assert.deepEqual(await p.evaluate(() => window.mapMotion), replay ? [] : ['g-light-path','g-follow-path'])
    assert.equal(await p.locator('.g-track .lit').count(),replay ? 2 : i+1)
    if (i === 1) {
      assert.match(await p.locator('.g-area-progress').innerText(),/2\/4 cleared/)
      await shot(p,'06-progress')
      await p.reload()
      await selected(p,3)
      assert.equal(await p.locator('.g-traveller').count(),0)
    }
  }
  await p.locator('.g-brand').click()
  await button(p,'Continue').waitFor()
  assert.match(await p.locator('.g-saved').innerText(),/03 Twin Beacons[\s\S]*6 stars/)
  await shot(p,'07-return')
  await button(p,'Start over').click()
  assert.equal(await button(p,'Erase progress').isDisabled(),true)
  await button(p,'Cancel').click()
  await button(p,'Continue').click()
  await selected(p,3)
  await p.goBack()
  await button(p,'Continue').waitFor()
  await p.context().close()
  console.log('New player, prologue, 6 runes, 3 region boundaries, real 01+02 clears, replay and resume passed')
}

async function mobileAndLayout(browser) {
  const p = await open(browser,{width:360,height:800})
  const hit = await p.locator('.g-sigils button').evaluateAll(el => el.map(x => [x.offsetWidth,x.offsetHeight,x.offsetTop]))
  assert.ok(hit.every(([w,h,y]) => w >= 44 && h >= 44 && y === hit[0][2]))
  await shot(p,'08-phone-home')
  await button(p,'Open the Grimoire').tap()
  await button(p,'Skip prologue').tap()
  await selected(p,1)
  await shot(p,'09-phone-map')
  await button(p,'The Void').tap()
  await selected(p,12)
  await button(p,'View prior trial').tap()
  await selected(p,11)
  await shot(p,'10-phone-lock')
  await button(p,'Current trial').tap()
  await selected(p,1)
  const original = await p.locator('.g-scrollmap').evaluate(e => e.scrollTop += 25)
  await button(p,'Enter trial').tap()
  await p.locator('textarea').waitFor()
  await p.locator('.g-mission-line a').tap()
  await selected(p,1)
  assert.ok(Math.abs(await p.locator('.g-scrollmap').evaluate(e => e.scrollTop) - original) < 2)
  for (const [width,height] of [[320,640],[360,800],[390,844],[430,932],[568,320],[720,450],[844,390],[768,1024],[1024,768],[1280,720],[1440,900]]) {
    await p.setViewportSize({width,height})
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    for (const i of [1,5,8,12]) {
      await p.locator('.g-regions button').nth([1,5,8,12].indexOf(i)).click()
      await selected(p,i)
      await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())))
      const data = await p.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect()
        const position = box('.g-node.chosen'), surface = box('.g-scrollmap'), action = box('.g-level-card .g-dark')
        const nodes = Array.from(document.querySelectorAll('.g-node'),e=>e.getBoundingClientRect())
        const crown = document.querySelector('.chosen .g-crown')?.getBoundingClientRect()
        return {
          overflow:document.documentElement.scrollWidth-innerWidth,
          visible:(crown?.top ?? position.top)>=surface.top-1 && position.bottom<=surface.bottom+1 && position.left>=0 && position.right<=innerWidth,
          action:action.top>=0 && action.bottom<=innerHeight+1,
          card:box('.g-level-card').height/innerHeight,
          target:Math.min(...nodes.map(n=>Math.min(n.width,n.height))),
          spacing:Math.min(...nodes.slice(1).map((n,j)=>n.top-nodes[j].top))
        }
      })
      measurements.push({width,height,level:i,...data})
      assert.ok(!data.overflow && data.visible && data.action && data.target>=44, JSON.stringify(measurements.at(-1)))
      if (width<=900) assert.ok(data.spacing>=76 && data.card<=.461, JSON.stringify(measurements.at(-1)))
    }
    if (width===568) await shot(p,'11-landscape')
  }
  await p.context().close()
  console.log('Touch, scroll restoration, 11 viewport sizes × 4 regions passed')
}
async function edgeCases(browser) {
  // Simulated old-format and complete saves are test fixtures, never shipped to players.
  const legacy = await open(browser,{save:{best:[1,2],last:'INSERT'},reducedMotion:'reduce'})
  assert.match(await legacy.locator('.g-saved').innerText(),/03 Twin Beacons[\s\S]*3 stars.*Summon/)
  await button(legacy,'Continue').click()
  await selected(legacy,3)
  await button(legacy,'Starspire').click()
  assert.equal(await legacy.evaluate(() => document.getAnimations().length),0)
  await legacy.goto(base+'#/guild/trial/12')
  await selected(legacy,3)
  assert.match(await legacy.locator('.g-reason').innerText(),/Clear Trial 11/)
  await legacy.context().close()
  const complete = await open(browser,{save:{best:Array(12).fill(1),current:11,last:'DROP'}})
  await button(complete,'Revisit the Star Map').click()
  await selected(complete,12)
  assert.equal(await complete.locator('.g-node.done').count(),12)
  assert.equal(await complete.locator('.g-track .lit').count(),11)
  await complete.context().close()
  for (const width of [390,1440]) {
    const offline = await open(browser,{width,broken:true})
    await button(offline,'Open the Grimoire').click()
    await button(offline,'Skip prologue').click()
    await offline.locator('.g-as-list').waitFor()
    assert.equal(await offline.locator('.g-node').count(),12)
    await button(offline,'Mistwood').click()
    await selected(offline,5)
    await button(offline,'Current trial').click()
    await button(offline,'Enter trial').click()
    await offline.locator('textarea').waitFor()
    await offline.context().close()
  }
  console.log('Simulated legacy / 12 one-star clears, locked deep link, reduced motion and broken desktop/phone images passed')
}

async function main() {
  fs.mkdirSync(out,{recursive:true})
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    await realPlay(browser)
    await mobileAndLayout(browser)
    await edgeCases(browser)
    assert.deepEqual(problems,[])
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({chrome:browser.version(),problems,measurements},null,2))
    console.log('No page errors, console errors, warnings or missing resources')
  } catch (error) {
    for (const context of browser.contexts()) for (const p of context.pages()) {
      console.error(p.url(),problems)
      await p.screenshot({path:path.join(out,'failure.png'),fullPage:true})
    }
    throw error
  } finally {
    await browser.close()
  }
}
main().catch(error => {console.error(error); process.exitCode=1})
