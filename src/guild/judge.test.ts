import initSqlJs from 'sql.js'
import { describe, it, expect } from 'vitest'
import { judge, type Request } from './judge'
import { missions } from './world'

const SQL = await initSqlJs()
const run = (input: string, mode: Request['mode'] = 'cast') =>
  judge(SQL, { id: 0, input, mode, confirmed: false })

describe('The Lost Roster with SQLite', () => {
  it('uses fresh data after an error or blocked operation', () => {
    expect(run('DELETE FROM villagers').pass).toBeUndefined()
    expect(run('SELECT missing FROM villagers').issue?.code).toBe('COLUMN')
    expect(run('SELECT name FROM nowhere').issue?.code).toBe('TABLE')
    expect(run('SELECT name, FROM villagers').issue?.code).toBe('SYNTAX')
    expect(run(missions[0].answer).result?.values).toEqual([['Erin'], ['Lynn'], ['Luna'], ['Wren'], ['Noah']])
  })

  it('accepts reordered rows but rejects missing rows or a wrong projection', () => {
    expect(run('SELECT name AS NAME FROM villagers ORDER BY rank DESC').pass).toBe(true)
    const missed = run('SELECT name FROM villagers WHERE rank >= 3')
    expect(missed.pass).toBe(false)
    expect(missed.result?.values).toHaveLength(3)
    expect(run('SELECT name FROM villagers WHERE 0').result).toEqual({columns: ['name'], values: []})
    expect(run('SELECT name AS role FROM villagers').pass).toBe(false)
  })

  it('distinguishes empty and null cells in an ungraded test', () => {
    const preview = run("SELECT NULL, '', 'NULL' FROM villagers LIMIT 1", 'try')
    expect(preview.result?.values).toEqual([[null, '', 'NULL']])
    expect(preview.pass).toBeUndefined()
    expect(preview.wanted).toBeUndefined()
  })

  it('returns exactly 200 rows and never scores a truncated result', () => {
    const many = 'SELECT a.name FROM villagers a, villagers b, villagers c, villagers d LIMIT '
    expect(run(many + '200', 'try').result?.values).toHaveLength(200)
    for (const mode of ['try', 'cast'] as const) {
      const over = run(many + '201', mode)
      expect(over.issue?.reason).toBe('row-limit')
      expect(over.result).toBeUndefined()
      expect(over.pass).toBeUndefined()
      expect(over.wanted).toBeUndefined()
    }
    expect(run(missions[0].answer).pass).toBe(true)
  })
})
