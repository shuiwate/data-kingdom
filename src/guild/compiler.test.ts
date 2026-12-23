import { describe, expect, it } from 'vitest'
import { compile } from './compiler'
import { trace, slots } from './trace'
import { missions } from './world'

describe('Trial 01 · editor, mirror and circle', () => {
  it('starts with two teaching cards and a non-blocking warning', () => {
    const { starter, cards } = missions[0]
    expect(cards).toEqual(['SELECT', 'FROM'])
    const c = compile(starter, 0)
    expect(c.sql).toBe('SELECT *\nFROM villagers')
    expect(c.warning).toMatch(/every column/)
    expect(c.problem).toBeUndefined()
    const edited = compile(starter.replace('*', 'name'), 0)
    expect(edited.sql).toBe(missions[0].answer)
    expect(edited.warning).toBe('')
  })

  it.each([
    '【reveal】name【Trace】villagers【Ward】rank >= 1【Order】rank DESC',
    '【探测咒】name 【溯源咒】villagers 【结界咒】rank >= 1 【律令咒】rank DESC;',
    'SELECT name FROM villagers WHERE rank >= 1 ORDER BY rank DESC',
  ])('preserves clause order and source offsets for %s', input => {
    const c = compile(input, 0)
    expect(c.problem).toBeUndefined()
    expect(c.sql).toBe('SELECT name FROM villagers WHERE rank >= 1 ORDER BY rank DESC')
    const parts = trace(input, c, 3)
    const ready = slots(input, parts, c, true).filter(slot => slot.state === 'Ready')
    expect(ready.map(slot => slot.label)).toEqual(['SELECT', 'FROM', 'WHERE', 'ORDER BY'])
    expect(input.slice(...parts[2].source)).toMatch(/rank >= 1$/)
    expect(c.sql.slice(...parts[3].sql)).toBe('ORDER BY rank DESC')
  })

  it('keeps multiline strings, escaped quotes and spell names inside data intact', () => {
    const literal = "'A''s  \n  【Ward】WHERE;  '"
    const c = compile('【Reveal】' + literal + '\n【Trace】villagers', 0)
    expect(c.sql).toBe('SELECT ' + literal + '\nFROM villagers')
    expect(c.keys).toEqual(['SELECT', 'FROM'])
    expect(c.words).toEqual(['SELECT', undefined, 'FROM'])
    expect(c.problem).toBeUndefined()
  })

  it('flags a missing source without inserting executable text', () => {
    const input = '【Reveal】name;'
    const c = compile(input, 0)
    expect(c.sql).toBe('SELECT name')
    expect(slots(input, trace(input, c, 0), c, false, c.problem)[1].state).toBe('Missing')
  })

  it.each([
    ['【Reveal】name WHERE rank > 2 FROM villagers', 'ORDER'],
    ['【Unknown】name FROM villagers', 'SYNTAX'],
    ['SELECT name FROM villagers; SELECT name FROM villagers', 'SYNTAX'],
    ['UPDATE villagers SET rank=1 WHERE id=1', 'SCOPE'],
  ])('blocks %s', (input, code) => expect(compile(input, 0).problem?.code).toBe(code))
})
