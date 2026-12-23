import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

async function imageUrl(name) {
  const mime = name.endsWith('.svg') ? 'svg+xml' : 'webp'
  const bytes = await readFile('public/guild/' + name)
  return 'data:image/' + mime + ';base64,' + bytes.toString('base64')
}

// The star map chooses an image at runtime, so Vite cannot inline its paths.
const mapImages = {}
for (const name of ['atlas', 'compact/region-0', 'compact/region-1', 'compact/region-2', 'compact/region-3']) {
  mapImages[name] = await imageUrl(name + '.webp')
}
const symbols = await readFile('src/guild/glyphs.svg', 'utf8')

// For file://, package the Worker as a Blob and let Vite inline the WASM bytes.
const result = await build({
  base: './',
  plugins: [
    {
      name: 'inline-guild-assets',
      enforce: 'pre',
      load(id) {
        // Local SVG symbols work with <use> even when Chrome blocks data URL references.
        if (id.endsWith('/guild/glyphs.svg?url')) return "export default ''"
      },
      transform(code, id) {
        if (id.endsWith('/guild/Journey.tsx')) {
          const source = "import.meta.env.BASE_URL + 'guild/' + src + '.webp'"
          if (!code.includes(source)) throw new Error('Check the star map image paths before packaging')
          return code.replace(source, JSON.stringify(mapImages) + '[src]')
        }
        if (!id.endsWith('/guild/useEngine.ts')) return
        const original = './sql.worker.ts?worker'
        if (!code.includes(original)) throw new Error('Check the Worker entry before packaging')
        return code.replace(original, original + '&inline')
      },
    },
  ],
  build: {
    write: false,
    assetsInlineLimit: 4_000_000,
    modulePreload: false,
    cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const files = result.output
const js = files.filter((f) => f.type === 'chunk')
if (js.length !== 1) throw new Error('Expected one JS bundle')
let styles = files.find((f) => f.fileName.endsWith('.css')).source
const images = styles.matchAll(/url\(\.\.\/guild\/([\w/-]+\.(?:svg|webp))\)/g)
const variables = new Map()
for (const [ref, name] of images) {
  if (variables.has(ref)) continue
  const key = '--offline-image-' + variables.size
  variables.set(ref, key + ':url(' + await imageUrl(name) + ')')
  styles = styles.replaceAll(ref, 'var(' + key + ')')
}
styles = ':root{' + [...variables.values()].join(';') + '}' + styles
const code = js[0].code
const notices = await Promise.all(
  ['font', 'sql-js', 'lucide'].map((n) => readFile('public/guild/' + n + '-LICENSE.txt', 'utf8')),
)
const html =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Data Kingdom · SQL Adventurers’ Guild</title>' +
  '<style>' +
  styles +
  '</style><div aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">' +
  symbols +
  '</div><div id="root"></div><script type="module">if(!location.hash) location.hash="/guild";\n' +
  code.replace(/<\/script/gi, '<\\/script') +
  '</script>\n<!--\n' +
  notices.join('\n') +
  '\n--></html>'
const output = process.argv[2] ?? 'outputs'
await mkdir(output, { recursive: true })
await writeFile(join(output, '数据王国-离线游戏.html'), html)
console.log(
  files.map((f) => f.fileName),
  Buffer.byteLength(html),
  'bytes',
)
