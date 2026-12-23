import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

// Check whitespace without reformatting existing SQL, CSS or JSX literals.
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  { encoding: 'utf8' }).split('\0')
let count = 0
for (const name of files) {
  if (!/\.(?:[cm]?[jt]sx?|css|html|json|ya?ml)$|^\.githooks\//.test(name)) continue
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(name)).replaceAll('\r\n', '\n')
  const lines = text.split('\n')
  for (const [i, line] of lines.entries()) {
    if (/^[ ]*\t|[ \t]$|\r|^(<<<<<<< |=======|>>>>>>> )/.test(line)) {
      console.error(name + ':' + (i + 1) + ' invalid indentation, trailing whitespace or merge marker')
      process.exitCode = 1
    }
  }
  if (!text.endsWith('\n')) {
    console.error(name + ': missing final newline')
    process.exitCode = 1
  }
  count++
}
if (!count) throw Error('No source files found')
console.log('Format checked', count, 'files')
