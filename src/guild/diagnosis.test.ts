import { describe, expect, it } from 'vitest'
import { compile, diagnose } from './compiler'
import { diagnosis, explain } from './diagnosis'
import type { Verdict } from './judge'

describe('Trial 01 · evidence and next steps', () => {
  it.each([
    ['SELECT name FROM village', 'no such table: village', 'Unknown Source', 'village', 'FROM'],
    ['SELECT names FROM villagers', 'no such column: names', 'Unknown Inscription', 'names', 'schema'],
    ['SELECT name, FROM villagers', 'near "FROM": syntax error', 'Broken Spell', 'parse', 'commas'],
  ])('explains %s using the engine response', (input, message, title, fact, action) => {
    const issue = diagnose(message)
    const code = diagnosis(0, compile(input, 0), issue)
    const [name, story, truth, next] = explain(0, code!, issue)
    expect(name).toBe(title)
    expect(story.length).toBeGreaterThan(10)
    expect(truth).toContain(fact)
    expect(next).toContain(action)
  })

  it('uses verified differences and does not grade a preview', () => {
    const c = compile('SELECT name FROM villagers WHERE rank > 4', 0)
    const result = {columns:['name'], values:[['Lynn']]}
    const test = {result, time: 1}
    expect(diagnosis(0, c, undefined, test)).toBeUndefined()
    const cast: Verdict = {...test, pass:false, wanted:{columns:['name'], values:[['Erin'], ['Lynn']]}}
    expect(explain(0, 'RESULT_MISMATCH', undefined, cast)[2]).toContain('Missing rows: 1')
  })

  it('distinguishes limit, engine failure and timeout without changing v1 scope codes', () => {
    const c = compile('SELECT name FROM villagers', 0)
    expect(diagnosis(0,c,{code:'SCOPE',message:'',reason:'row-limit'})).toBe('RESULT_LIMIT')
    expect(diagnosis(0,c,{code:'TIMEOUT',message:'Engine failed to load'})).toBe('ENGINE_START_FAILED')
    expect(diagnosis(0,c,{code:'TIMEOUT',message:'Query timed out'})).toBe('QUERY_TIMEOUT')
  })
})
