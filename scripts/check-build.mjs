import { execFileSync } from 'node:child_process'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const npmVersion = execFileSync(process.execPath, [process.env.npm_execpath, '--version'], { encoding: 'utf8' }).trim()

export function checkBuild() {
  const node = readFileSync('.node-version', 'utf8').trim()
  const { packageManager } = JSON.parse(readFileSync('package.json', 'utf8'))
  if (process.versions.node !== node || 'npm@' + npmVersion !== packageManager) {
    throw Error(`Build requires Node ${node} and ${packageManager}, found ${process.version} and npm@${npmVersion}`)
  }
  // Check actual bytes, even on a clean Git tree with a legacy CRLF checkout.
  const files = globSync(['src/**/*', 'public/**/*', 'scripts/**/*', 'index.html', '*.json', 'vite.config.ts'],
    { withFileTypes: true })
  const invalid = files.filter(f => f.isFile() && /\.(?:[cm]?[jt]sx?|css|svg|txt|html|json)$/i.test(f.name))
    .map(f => join(f.parentPath, f.name)).filter(file => readFileSync(file).includes(13))
  if (invalid.length) throw Error('Expected LF line endings. Use a fresh checkout. Check ' + invalid.join(', '))
  console.log(`Node ${node}, ${packageManager}, LF build inputs`)
}

if (import.meta.main) checkBuild()
