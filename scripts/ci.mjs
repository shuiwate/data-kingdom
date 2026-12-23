import { execFileSync, spawnSync } from 'node:child_process'
import { closeSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { checkBuild, npmVersion } from './check-build.mjs'

const mode = process.argv[2]
if (!['quick', 'push', 'full'].includes(mode) || !process.env.npm_execpath) throw Error('Use npm run check:quick, ci:push or ci:full')
const quick = mode === 'quick'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const sha = git('rev-parse', 'HEAD')
const clean = () => !git('status', '--porcelain', '--untracked-files=normal')
const env = process.env
const prefix = 'tmp/ci/'
mkdirSync(prefix, { recursive: true })
const dir = mkdtempSync(prefix + mode + '-' + sha.slice(0, 8) + '-')
const dist = resolve(dir, 'site')
const results = join(dir, 'reports')
mkdirSync(results)
const summary = {
  mode, sha, source: quick ? 'working-tree' : env.PR_HEAD_SHA || sha, base: env.BASE_SHA || null,
  started: new Date().toISOString(), node: process.version, npm: npmVersion, platform: process.platform, arch: process.arch,
  lock: createHash('sha256').update(readFileSync('package-lock.json')).digest('hex'),
  status: 'running', steps: [],
}
const save = () => writeFileSync(join(results, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')
console.log('Evidence:', results, 'HEAD:', sha)
save()

function step(name, args, extra = {}) {
  const log = join(results, name + '.log')
  const command = args[0] === 'npm' ? [env.npm_execpath, ...args.slice(1)] : args
  console.log('>>>', name, args.join(' '))
  const entry = { name, args, status: 'running' }
  summary.steps.push(entry)
  save()
  const start = Date.now()
  const fd = openSync(log, 'wx')
  let run
  try {
    run = spawnSync(process.execPath, command, {
      env: { ...env, CI: 'true', ...extra }, stdio: ['ignore', fd, fd],
    })
  } finally {
    closeSync(fd)
  }
  console.log(readFileSync(log, 'utf8'))
  entry.ms = Date.now() - start
  entry.exitCode = run.status
  entry.status = run.status === 0 ? 'passed' : 'failed'
  save()
  if (run.error) throw run.error
  if (run.status !== 0) throw Error(name + ' failed. See ' + log)
}

// A missing push base, new branch or force push without a reachable base gets the full suite.
function needsBrowser() {
  const base = summary.base
  if (mode !== 'push' || !/^[0-9a-f]{40}$/.test(base) || /^0+$/.test(base)) return true
  try {
    const changes = git('diff', '--no-renames', '--name-only', '-z', base, sha).split('\0').filter(Boolean)
    summary.changes = changes
    return changes.some(file => file !== 'README.md' && !file.startsWith('notes/'))
  } catch {
    return true
  }
}

function manifest(root) {
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  if (!files.length) throw Error('Empty build at ' + root)
  return files.map(f => {
    const file = join(f.parentPath, f.name)
    return createHash('sha256').update(readFileSync(file)).digest('hex') + '  ' + file.slice(root.length + 1).replaceAll('\\', '/')
  }).sort().join('\n') + '\n'
}

try {
  checkBuild()
  if (!quick) {
    if (!clean() || (env.GITHUB_SHA && env.GITHUB_SHA !== sha)) throw Error('Expected clean checkout of requested SHA')
    summary.browser = needsBrowser()
    step('install', ['npm', 'ci', '--no-audit', '--no-fund'])
  }
  step('format', ['npm', 'run', 'format:check'])
  step('lint', ['npm', 'run', 'lint'])
  if (!quick) step('types', ['npm', 'run', 'typecheck'])
  const report = join(results, 'vitest.json')
  step('unit', ['npm', 'test', '--', '--reporter=default', '--reporter=json', '--outputFile.json=' + report])
  step('baseline', ['scripts/check-unit.mjs', report])
  if (!quick) {
    step('integration', ['npm', 'run', 'test:guild'])
    step('regression', ['tests/guild-design.mjs'])
    step('build', ['npm', 'run', 'build', '--', '--outDir', dist])
    const hashes = manifest(dist)
    writeFileSync(join(results, 'build.sha256'), hashes)
    summary.manifestSha256 = createHash('sha256').update(hashes).digest('hex')
    const repeat = resolve(dir, 'repeat')
    step('rebuild', ['npm', 'run', 'build', '--', '--outDir', repeat])
    const rebuilt = manifest(repeat)
    writeFileSync(join(results, 'rebuild.sha256'), rebuilt)
    if (rebuilt !== hashes) throw Error('Non-reproducible build. Compare build.sha256 and rebuild.sha256')
    summary.reproducible = true
    if (summary.browser) {
      for (const suite of ['m2', 'm0', 'm1', 'p0', 'p1']) {
        const out = resolve(results, suite)
        mkdirSync(out)
        step(suite, ['tests/guild-' + suite + '.cjs'], { GUILD_DIST: dist, GUILD_OUTPUT: out })
      }
    }
    if (!clean() || git('rev-parse', 'HEAD') !== sha) throw Error('Source changed during CI')
  }
  summary.status = 'passed'
} catch (error) {
  summary.status = 'failed'
  summary.error = error.message
  throw error
} finally {
  summary.finished = new Date().toISOString()
  save()
  console.log(summary.status, results)
}
