import assert from 'node:assert/strict'
import { createServer } from 'vite'
import initSqlJs from 'sql.js'

const vite = await createServer({
  // Keep the test server from invalidating a running dev server's dependencies.
  cacheDir: 'node_modules/.vite-guild-test',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
try {
  const { judge } = await vite.ssrLoadModule('/src/guild/judge.ts')
  const { missions, isBoss } = await vite.ssrLoadModule('/src/guild/world.ts')
  const { compareResults } = await vite.ssrLoadModule('/src/guild/comparison.ts')
  assert.deepEqual(missions.map((_,i)=>i+1).filter(n=>isBoss(n-1)), [4,7,11,12])
  const SQL = await initSqlJs()
  const cast = (id, input, confirmed = false, mode = 'cast') => judge(SQL, { id, input, confirmed, mode })
  for (const [id, m] of missions.entries()) {
    const answer = cast(id, m.answer, true)
    assert.equal(answer.pass, true, m.title + ' ' + JSON.stringify(answer))
    assert.ok(!cast(id, m.starter).pass, m.title + ' starter')
    const trial = cast(id, m.answer, true, 'try')
    assert.equal(trial.pass, undefined)
    assert.equal(trial.wanted, undefined)
    if (id === 11) assert.equal(trial.issue.code, 'SEAL')
    else assert.deepEqual(trial.result,answer.result)
  }
  assert.equal(cast(0, '【探测咒】name\n【溯源咒】villagers').pass, true)
  assert.equal(cast(0, 'SELECT name FROM villagers ORDER BY name DESC').pass, true)
  assert.equal(cast(0, 'SELECT name FROM villagers UNION ALL SELECT name FROM villagers').pass, false)
  assert.equal(cast(0, 'SELECT * FROM villagers').pass, false)
  assert.equal(cast(1, 'SELECT name FROM villagers WHERE id=77').result.values.length, 0)
  assert.equal(cast(0, 'SELECT a FROM villagers').issue.code, 'COLUMN')
  assert.equal(cast(1, 'SELECT name WHERE id=3 FROM villagers').issue.code, 'ORDER')
  assert.equal(cast(0, 'SELECT name FROM villagers; DROP TABLE old_log').result, undefined)
  assert.equal(cast(2, 'SELECT name,rank FROM villagers WHERE rank>=4 ORDER BY rank').pass, false)
  for (const condition of [
    '',
    ' WHERE 1=1',
    ' WHERE power >= 0',
    ' WHERE (1) OR id=1',
    ' WHERE id>0',
    ' WHERE id=id',
    ' WHERE true',
    ' WHERE power IS NOT NULL',
  ]) {
    for (const [id, op] of [
      [9, 'UPDATE crystals SET power=9'],
      [10, 'DELETE FROM crystals'],
    ]) {
      for (const mode of ['probe', 'try', 'cast']) {
        const v = cast(id, op + condition, false, mode)
        assert.equal(v.issue?.code, 'RANGE', op + condition)
        assert.equal(v.affected, 6)
        assert.equal(v.result, undefined)
      }
    }
  }
  assert.equal(cast(9, "UPDATE crystals SET power='WHERE 1=2'").issue.code, 'RANGE')
  assert.equal(cast(10, 'DELETE FROM crystals WHERE random()>2').issue.code, 'RANGE')
  assert.equal(cast(10, 'DELETE FROM crystals WHERE id=4').affected, 1)
  assert.equal(cast(0, 'DROP TABLE old_log', true).issue.code, 'SEAL')
  assert.equal(cast(11, 'DROP TABLE old_log').issue.code, 'SEAL')
  assert.equal(cast(11, 'DROP TABLE villagers', true).issue.code, 'SEAL')
  for (const mode of ['probe','try','cast']) {
    for (const [id,op] of [[9,'UPDATE crystals SET power=9'],[10,'DELETE FROM crystals']]) {
      const v = cast(id,op + ' WHERE random()>0',false,mode)
      assert.equal(v.issue.code,'RANGE')
      assert.equal(v.affected,undefined)
      assert.equal(v.result,undefined)
    }
    assert.equal(cast(11,'DROP TABLE old_log',false,mode).result,undefined)
  }
  const deletion=cast(10,missions[10].answer,false,'try')
  assert.equal(deletion.total,6)
  assert.deepEqual(deletion.result.values.map(row=>row[0]),[1,2,3,5,6])
  assert.equal(cast(10,missions[10].answer).total,6)
  assert.equal(cast(10,'',false,'backup').snapshot,undefined)
  const backup = cast(11, '', false, 'backup')
  const restored = new SQL.Database(backup.snapshot)
  assert.equal(restored.exec('SELECT COUNT(*) FROM old_log')[0].values[0][0], backup.total)
  assert.equal(backup.total,3)
  restored.close()
  const col = (...values) => ({columns:['id'],values:values.map(value=>[value])})
  const a = col(null,1,2,1)
  assert.ok(compareResults(a,{...col(1,1,2,null),columns:['ID']}).equal)
  assert.equal(compareResults(a,col(1,null,2)).left.rows.size,1)
  assert.equal(compareResults(a,col(1,null,2,1,1)).right.rows.size,1)
  assert.ok(!compareResults(col(1),col('1')).equal)
  assert.ok(!compareResults(col(null),col('NULL')).equal)
  assert.match(compareResults(col(1,2),col(2,1),true).summary,/order/)
  assert.deepEqual(cast(0,'SELECT name FROM villagers WHERE 0').result,{columns:['name'],values:[]})
  console.log('Passed 12 missions, spell compilation, isolation, preview guards, backup and scoring checks.')
} finally {
  await vite.close()
}
