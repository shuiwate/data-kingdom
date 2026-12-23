import { describe, expect, it } from 'vitest'
import { missions } from './world'
import { compile, type Problem } from './compiler'
import { diagnosis, feedback } from './diagnosis'
import type { Verdict } from './judge'
import { trace, slots, replaySteps, selectionAt } from './trace'
import { frameGuard } from './performance'
import { score, audioEvents } from './sound'

describe('镜面定位', () => {
  it('保持原文与编译偏移，忽略引用内容，同行 AS 截止在别名', () => {
    const input = "  【探测咒】name AS hero, '【结界咒】 WHERE' AS note 【溯源咒】villagers"
    const c = compile(input, 1)
    expect(c.sql).toContain("'【结界咒】 WHERE'")
    const parts = trace(input, c, 9)
    expect(parts.map(p => p.key)).toEqual(['SELECT','AS','AS','FROM'])
    expect(input.slice(...parts[1].source)).toBe('AS hero')
    expect(c.sql.slice(...parts[1].sql)).toBe('AS hero')
    expect(parts[2]).toMatchObject({owner:0, occurrence:2, version:9})
    expect(selectionAt(parts,input.indexOf('villagers'))).toBe(3)
  })

  it('嵌套查询不重复点亮外层 WHERE', () => {
    const q = 'SELECT name FROM villagers WHERE id IN (SELECT owner FROM crystals WHERE power > 3)'
    const c = compile(q,0)
    const parts = trace(q,c,2)
    expect(parts.filter(p=>p.key==='WHERE').map(p=>p.depth)).toEqual([0,1])
    expect(q.slice(...parts.at(-1)!.source)).toBe('WHERE power > 3')
    expect(replaySteps(parts,c.primary).map(p=>p.key)).toEqual(['FROM','WHERE','SELECT'])
  })

  it('04 关先投影再去重，之后排序', () => {
    const q = missions[3].answer
    const c = compile(q,3)
    expect(replaySteps(trace(q,c,1),c.primary).map(p=>p.key)).toEqual(['FROM','SELECT','DISTINCT','ORDER BY'])
  })

  it.each([[0,8],[7,2],[8,3],[9,3],[10,3],[11,3]])('专属法阵 %i', (id,length) => {
    const q = missions[id].answer
    const c = compile(q,id)
    const items = slots(q,trace(q,c,0),c,!c.problem,c.problem)
    expect(items).toHaveLength(length)
    if(id===11)expect(items.every(s=>s.state==='Sealed')).toBe(true)
  })
})

const missing = {
  pass:false, time:1, result:{columns:['owner'],values:[[1]]}, wanted:{columns:['owner'],values:[[1],[2]]},
} satisfies Verdict
const cases: Record<keyof typeof feedback,[string,number,Problem['code']?,string?,Verdict?,Problem['reason']?]> = {
  DELETE_WITHOUT_WHERE:['DELETE FROM crystals',10],
  UPDATE_WITHOUT_WHERE:['UPDATE crystals SET power=1',9],
  FULL_TABLE_DML:['DELETE FROM crystals WHERE 1=1',10,'RANGE','',{affected:6,total:6}],
  DML_RANGE_UNVERIFIED:['DELETE FROM crystals WHERE nope=1',10],
  FORBIDDEN_DROP:['DROP TABLE old_log',0],
  OUT_OF_SCOPE:['CREATE TABLE other(id)',7],
  CLAUSE_ORDER:['SELECT name WHERE id=1 FROM villagers',1],
  MISSING_REQUIRED_CLAUSE:['SELECT name',0],
  UNKNOWN_SPELL:['【错字】name',0],
  UNKNOWN_IDENTIFIER:['SELECT nmae FROM villagers',0,'COLUMN'],
  SYNTAX_ERROR:['SELECT , FROM villagers',0,'SYNTAX'],
  AMBIGUOUS_COLUMN:[missions[4].answer,4,'AMBIGUOUS'],
  AGGREGATE_GROUP_MISMATCH:['SELECT owner, SUM(power) AS total FROM crystals',5,undefined,'',missing],
  RESULT_LIMIT:['SELECT a.name FROM villagers a, villagers b, villagers c, villagers d',0,'SCOPE','',undefined,'row-limit'],
  QUERY_TIMEOUT:[missions[0].answer,0,'TIMEOUT','判题超时'],
  ENGINE_START_FAILED:[missions[0].answer,0,'TIMEOUT','启动超时'],
  DUPLICATE_PRIMARY_KEY:[missions[8].answer,8,'SYNTAX','UNIQUE constraint failed: crystals.id'],
  RESULT_MISMATCH:[missions[0].answer,0,undefined,'',missing],
  SELECT_ALL_COLUMNS:['SELECT * FROM villagers',0],
  INSERT_WITHOUT_COLUMNS:['INSERT INTO crystals VALUES (7,1,2)',8],
}
it.each(Object.entries(cases))('按证据诊断 %s', (kind,[q,id,code,message='',value,reason])=>{
  const c=compile(q,id)
  expect(diagnosis(id,c,code?{code,message,reason}:c.problem,value)).toBe(kind)
})
it('3 个连续慢帧减粒子，1 秒超过四分之一慢帧降级',()=>{
  const tick=frameGuard(20)
  expect(tick(40).trim).toBe(false)
  expect(tick(40).trim).toBe(false)
  expect(tick(40).trim).toBe(true)
  for(let i=3;i<24;i++)expect(tick(40).lite).toBe(false)
  expect(tick(40).lite).toBe(true)
  expect(tick(15)).toEqual({trim:false,lite:false})
})
it('20 个事件，两处静默，六个不同音型',()=>{
  const entries=Object.entries(audioEvents)
  expect(entries).toHaveLength(20)
  expect(entries.filter(e=>!e[1]).map(e=>e[0])).toEqual(['typing','waiting'])
  const tones = new Set([0,7,8,9,10,11].map(id=>JSON.stringify(score('release',missions[id].cards[0]))))
  expect(tones.size).toBe(6)
})
