import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import { compile } from '../compiler'
import { judge } from '../judge'
import {
  arcs, catalogMain, isBoss, logic, mainSpells, missions, notes, regionOf, regions, schema, seed, spells,
} from '../world'

describe('公会内容契约', () => {
  it('19 枚咒印一一对应，图鉴编号独立于教学顺序', () => {
    const lexicon = {
      SELECT: 'Reveal', INSERT: 'Summon', UPDATE: 'Transmute', DELETE: 'Purify', CREATE: 'Forge', DROP: 'Unbind',
      FROM: 'Trace', JOIN: 'Link', ON: 'Pact', WHERE: 'Ward', 'GROUP BY': 'Gather',
      HAVING: 'Judge', 'ORDER BY': 'Order', LIMIT: 'Focus', VALUES: 'Infuse', SET: 'Inscribe',
      WITH: 'Imprint', DISTINCT: 'Clarify', AS: 'Name',
    }
    expect(spells).toHaveLength(19)
    expect(Object.fromEntries(spells.map(([word, name]) => [word, name]))).toEqual(lexicon)
    const order = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP']
    expect(catalogMain.map(([word]) => word)).toEqual(order)
    expect(mainSpells.map(([word]) => word).sort()).toEqual([...order].sort())
    for (const [word, name, , , , , first] of spells) {
      expect(compile('【' + name + '】', first).sql).toBe(word)
      expect(missions.findIndex(m => m.cards.includes(word)), word).toBe(first)
    }
  })

  it('keeps the world, spell cards and trial prompts in English', () => {
    expect(JSON.stringify({ spells, missions, regions, schema, seed, notes })).not.toMatch(/[\u3400-\u9fff]/u)
  })

  it('reads all v1 spell names without changing quoted SQL', () => {
    const oldNames = [
      '创造咒', '召唤咒', '探测咒', '改造咒', '净化咒', '消解咒',
      '溯源咒', '联结咒', '契印', '结界咒', '归环咒', '裁决咒', '律令咒',
      '收束咒', '降灵咒', '改写咒', '刻印咒', '澄明符', '赋名符',
    ]
    spells.forEach(([word, , , , , , first], i) => {
      expect(compile('【' + oldNames[i] + '】', first).sql).toBe(word)
    })
    const mixed = "【reveal】'【探测咒】', '【Trace】'\n【溯源咒】villagers"
    expect(compile(mixed, 0).sql).toBe("SELECT '【探测咒】', '【Trace】'\nFROM villagers")
  })

  it('书写八弧和灵视回放各自保持规定顺序', () => {
    expect(arcs).toEqual(['SELECT', 'FROM', 'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT'])
    expect(logic).toEqual(['FROM', 'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'SELECT', 'DISTINCT', 'ORDER BY', 'LIMIT'])
  })

  it('12 关的分区、首领、主咒和行序要求与判题配置一致', () => {
    expect(missions).toHaveLength(12)
    expect(regions.map(r => r.at)).toEqual([0, 4, 7, 11])
    const ids = missions.map((_, id) => id)
    expect(ids.map(regionOf)).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3])
    expect(ids.filter(isBoss).map(id => id + 1)).toEqual([4, 7, 11, 12])
    expect(ids.filter(id => missions[id].ordered).map(id => id + 1)).toEqual([3, 4, 5, 7])
    for (const [id, mission] of missions.entries()) {
      expect(new Set(mission.cards).size).toBe(mission.cards.length)
      expect(compile(mission.answer, id, true).primary, mission.title).toBe(mission.cards[0])
    }
  })

  it('存档与魔导书共用十个诊断码', () => {
    expect(Object.keys(notes).sort()).toEqual([
      'AMBIGUOUS', 'COLUMN', 'DIFF', 'ORDER', 'RANGE', 'SCOPE', 'SEAL', 'SYNTAX', 'TABLE', 'TIMEOUT',
    ])
  })

  it('卷轴列名、类型及练习表行数与 SQLite 起始副本一致', async () => {
    const SQL = await initSqlJs()
    const db = new SQL.Database()
    try {
      db.run(seed)
      const sizes = { villagers: 5, crystals: 6, old_log: 3 }
      expect(Object.keys(schema).sort()).toEqual(Object.keys(sizes).sort())
      for (const [name, count] of Object.entries(sizes)) {
        const columns = db.exec('PRAGMA table_info(' + name + ')')[0].values
        expect(columns.map(([, field, type]) => [field, type])).toEqual(
          schema[name as keyof typeof schema].map(([field, type]) => [field, type]),
        )
        expect(db.exec('SELECT COUNT(*) FROM ' + name)[0].values).toEqual([[count]])
      }
      expect(db.exec('PRAGMA foreign_key_check')).toEqual([])
    } finally {
      db.close()
    }
  })
})

it('第一关从预检到通过，只有正式不符才附目标结果', async () => {
  const SQL = await initSqlJs()
  const request = { id: 0, input: missions[0].starter, confirmed: false }
  const probe = judge(SQL, { ...request, mode: 'probe' })
  expect(probe).toEqual({})
  const preview = judge(SQL, { ...request, mode: 'try' })
  expect(preview.result?.columns).toEqual(['id', 'name', 'role', 'rank'])
  expect(preview.result?.values).toHaveLength(5)
  expect(preview.pass).toBeUndefined()
  expect(preview.wanted).toBeUndefined()
  const mismatch = judge(SQL, { ...request, mode: 'cast' })
  expect(mismatch.pass).toBe(false)
  expect(mismatch.result).toEqual(preview.result)
  expect(mismatch.wanted?.columns).toEqual(['name'])
  const passed = judge(SQL, { ...request, mode: 'cast', input: request.input.replace('*', 'name') })
  expect(passed.pass).toBe(true)
  expect(passed.wanted).toBeUndefined()
  expect(passed.result).toEqual(mismatch.wanted)
})
