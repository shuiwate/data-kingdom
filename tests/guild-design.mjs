// Validate the shipped palette against the numbered design source, not the art demo.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const spec = read('docs/03-设计系统与魔法物件.md')
const css = read('src/guild/tokens.css')
const sheet = read('src/guild/glyphs.svg')
const section = (a, b) => spec.slice(spec.indexOf('\n## ' + a + '.'), spec.indexOf('\n## ' + b + '.'))
const names = new Set(section(1, 2).match(/--g-[\w-]+/g))
const block = css.match(/\.guild\s*\{([^}]+)\}/)?.[1] ?? ''
const tokens = new Map([...block.matchAll(/(--g-[\w-]+):\s*([^;]+);/g)].map(([, key, value]) => [key, value]))
assert.equal(names.size, 154)
assert.deepEqual(new Set(tokens.keys()), names)
assert.doesNotMatch(css, /:root\b/)
function resolve(key, chain = []) {
  assert(!chain.includes(key), '变量循环引用 ' + key)
  const value = tokens.get(key)
  assert(value, '未定义 ' + key)
  return value.replace(/var\((--g-[\w-]+)\)/g, (_, ref) => resolve(ref, [...chain, key]))
}
for (const name of names) resolve(name)

// Match single values, aliases and the four individual colors of each spell.
// Composite type styles are checked by computed style in the browser.
let compared = 0
for (const line of section(1, 2).split('\n')) {
  for (const [, key, value] of line.matchAll(/\x60(--g-[\w-]+)\x60\s*(?:\|\s*)?\x60([^\x60]+)\x60/g)) {
    if (key.startsWith('--g-font-')) continue
    assert.equal(resolve(key), value.startsWith('#') ? value : value.replace(
      /var\((--g-[\w-]+)\)/g, (_, ref) => resolve(ref),
    ), key)
    compared++
  }
}
assert.equal(compared, 145)

const ids = [...section(4, 5).matchAll(/\x60(g-[\w-]+)\x60/g)].map(m => m[1])
const symbols = [...sheet.matchAll(/<symbol\s+id="(g-[\w-]+)"/g)].map(m => m[1])
assert.equal(new Set(ids).size, 37)
assert.equal(symbols.length, new Set(symbols).size, '重复的图形 ID')
for (const id of ids) assert(symbols.includes(id), id)

function luminance(key) {
  const color = resolve(key)
  assert.match(color, /^#[a-f0-9]{6}$/i)
  const [r, g, b] = color.slice(1).match(/../g).map(hex => {
    const c = parseInt(hex, 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const pairs = [...spec.matchAll(/\x60(--g-[\w-]+)\x60 \| \x60(--g-[\w-]+)\x60 \| [\d.]+∶1 \| ([\d.]+)∶1/g)]
assert.equal(pairs.length, 18)
for (const [, ink, bg, threshold] of pairs) {
  const a = luminance(ink), b = luminance(bg)
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  assert(ratio >= Number(threshold), ink + '/' + bg + ' 对比度 ' + ratio)
}
console.log('设计基线通过 · 154 个变量、145 个单值或组合值、37 个图形、18 组实色对比度')
