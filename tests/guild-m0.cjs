// Optional browser acceptance after npm run check:m0, with Playwright and Chrome.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

const dist = path.resolve(process.env.GUILD_DIST || 'tmp/guild-m0-dist')
const site = 'https://m0.test/'
const key = 'data-kingdom.v1'

async function check(page) {
  const errors = []
  page.setDefaultTimeout(7000)
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    const file = path.resolve(dist, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    if (url.origin + '/' !== site || !file.startsWith(dist + path.sep) || !fs.existsSync(file)) return route.abort()
    return route.fulfill({ path: file, contentType: file.endsWith('.wasm') ? 'application/wasm' : undefined })
  })
  const go = async (hash, selector) => {
    await page.goto(site + '#/' + hash)
    await page.locator(selector).first().waitFor()
  }
  const cover = async () => {
    await go('', '.g-start')
    assert.equal(page.url(), site + '#/guild')
    assert.equal(await page.locator('.site-header, .g-return, a[href="#/learn"]').count(), 0)
    return page.evaluate(() => ['body', 'main h1', '.g-start'].map(selector => {
      const style = getComputedStyle(document.querySelector(selector))
      return [style.font, style.color, style.backgroundColor, style.getPropertyValue('--g-page')]
    }))
  }
  const baseline = await cover()
  assert.equal(baseline[0][3], '')
  assert.ok(baseline[1][3])
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
    .some(e => /\/(shop\.sql|Trial-|sql\.worker-|sql-wasm-)/i.test(e.name))), false)
  await page.evaluate(() => { localStorage.courseFixture = 'keep' })
  await go('guild', '.g-start')
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--g-page')), '')
  await page.waitForFunction(() => [...document.querySelectorAll('.g-sigils use')].every(el => el.getBBox().width > 0))
  assert.deepEqual(await page.locator('.g-sigils svg').evaluateAll(nodes => nodes.map(n => n.dataset.symbol)),
    ['select', 'insert', 'update', 'delete', 'create', 'drop'])

  for (const width of [1440, 360]) {
    await page.setViewportSize({width, height: 900})
    const sizes = await page.locator('.guild').evaluate(root => {
      const el = document.createElement('span')
      root.append(el)
      const values = ['display','chapter','section','card','body','note','control','code','number'].map(role => {
        el.style.font = 'var(--g-font-' + role + ')'
        return parseFloat(getComputedStyle(el).fontSize)
      })
      el.remove()
      return values
    })
    assert.deepEqual(sizes, width === 1440 ? [72,40,28,22,17,14,16,17,16] : [42,30,23,18,16,14,16,16,16])
    assert.equal(await page.locator('.g-title h1').evaluate(el => getComputedStyle(el).fontSize), width === 1440 ? '72px' : '42px')
    const symbols = await page.locator('.g-sigils svg').evaluateAll(list => list.map(svg => {
      const rect = svg.getBoundingClientRect()
      return [rect.width, rect.height]
    }))
    assert.deepEqual(symbols, Array(6).fill(width === 1440 ? [32,32] : [24,24]))
  }
  const settings = page.getByRole('button', { name: 'Settings', exact: true })
  await settings.click()
  await page.locator('dialog h2:focus').waitFor()
  await page.getByText('Reduce motion', { exact: true }).click()
  await page.locator('.guild.g-quiet').waitFor()
  assert.deepEqual(await page.locator('.guild').evaluate(el => ['cast','reward','charge','press','toast-time']
    .map(key => {
      const time = getComputedStyle(el).getPropertyValue('--g-' + key).trim()
      return parseFloat(time) * (time.endsWith('ms') ? 1 : 1000)
    })), [0, 0, 0, 0, 3200])
  await page.keyboard.press('Escape')
  assert.equal(await settings.evaluate(el => document.activeElement === el), true)
  console.log('Scoped tokens, 9 type styles, glyphs, dialog focus and quiet preference passed')

  await go('guild/trial', '.g-actions .g-gold[aria-disabled=false]')
  assert.equal(page.url(), site + '#/guild/trial/1')
  const cast = page.locator('.g-actions .g-gold')
  for (const [width, height] of [[320,640],[360,800],[390,844],[430,932],[1024,768],[1440,900]]) {
    await page.setViewportSize({width, height})
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'width ' + width)
    const actions = await page.locator('.g-actions button').evaluateAll(nodes => nodes.map(el => [el.offsetWidth, el.offsetHeight]))
    if (width < 761) assert.deepEqual(actions, Array(2).fill([(width - 36) / 2, 48]))
    const editor = await page.locator('textarea').evaluate(el => {
      const css = getComputedStyle(el)
      return [css.fontSize, css.lineHeight, css.color]
    })
    assert.deepEqual(editor, [width < 761 ? '16px' : '17px', '36px', 'rgb(244, 241, 223)'])
  }
  // Resizing can move the button underneath the pointer left by the settings check.
  await page.mouse.move(1, 1)
  const colors = el => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]
  assert.deepEqual(await cast.evaluate(colors), ['rgb(212, 175, 98)', 'rgb(23, 24, 23)'])
  await cast.hover()
  assert.equal((await cast.evaluate(colors))[0], 'rgb(230, 199, 126)')
  await page.mouse.down()
  assert.equal((await cast.evaluate(colors))[0], 'rgb(190, 150, 81)')
  await page.mouse.up()
  await page.locator('#cast-status [data-symbol=error]').waitFor()
  await page.locator('textarea').fill('')
  await page.locator('.g-actions .g-gold[aria-disabled=true]').waitFor()
  assert.deepEqual(await cast.evaluate(colors), ['rgb(32, 41, 50)', 'rgb(187, 201, 206)'])
  await page.mouse.move(1, 1)
  assert.deepEqual(await cover(), baseline)
  console.log('Trial deep link, 6 viewport sizes, real button states, mismatch icon and standalone cover passed')

  await page.evaluate(k => localStorage.setItem(k, '{broken'), key)
  await page.reload()
  await page.locator('.guild > [role=alert]').waitFor()
  await page.getByRole('button', {name:'Retry save'}).click()
  assert.equal(await page.evaluate(k => localStorage.getItem(k), key), '{broken')
  assert.equal(await page.evaluate(() => localStorage.courseFixture), 'keep')
  assert.deepEqual(errors, [])
  console.log('Malformed save and course storage isolation passed')
}

async function main() {
  const browser = await chromium.launch({ channel:process.env.GUILD_BROWSER || 'chrome', headless:true })
  try {
    await check(await browser.newPage({ viewport: {width: 1440, height: 900}, reducedMotion: 'no-preference' }))
  } catch (error) {
    const out = process.env.GUILD_OUTPUT || 'tmp'
    fs.mkdirSync(out, {recursive:true})
    for (const ctx of browser.contexts()) for (const p of ctx.pages()) {
      await p.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(console.error)
    }
    throw error
  } finally {
    await browser.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
