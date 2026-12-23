import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { relative, sep } from 'node:path'

const report = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const ids = new Set()
const files = new Set()
for (const suite of report.testResults) {
  const file = relative('.', suite.name).split(sep).join('/')
  assert.ok(file.startsWith('src/') && !files.has(file), 'Unexpected or duplicate suite ' + file)
  files.add(file)
  for (const test of suite.assertionResults) {
    const id = file + ' :: ' + test.fullName
    assert.equal(test.status, 'passed', id)
    assert.ok(!ids.has(id), 'Duplicate test ' + id)
    ids.add(id)
  }
}
const baseline = JSON.parse(readFileSync(new URL('./m2-tests.json', import.meta.url), 'utf8'))
assert.equal(new Set(baseline).size, 95, 'Invalid M2 baseline')
for (const id of baseline) assert.ok(ids.has(id), 'Missing M2 test ' + id)
assert.ok(report.success && ids.size === report.numTotalTests && report.numPassedTests === ids.size)
console.log(files.size, 'source files,', ids.size, 'distinct tests passed, all 95 M2 cases present')
