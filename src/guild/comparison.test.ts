import { describe, expect, it } from 'vitest'
import type { QueryExecResult } from 'sql.js'
import { compareResults } from './comparison'

const table = (columns: string[], values: QueryExecResult['values'] = []) => ({ columns, values })
const column = (...values: QueryExecResult['values'][number]) => table(['name'], values.map(v => [v]))

describe('Result evidence', () => {
  it('marks only the extra three columns of the roster', () => {
    const diff = compareResults(column(), table(['id', 'name', 'role', 'rank']))
    expect(diff.equal).toBe(false)
    expect(diff.left.columns).toEqual([])
    expect(diff.right.columns).toEqual([0, 2, 3])
    expect(diff.summary).toContain('Extra columns: id, role, rank')
  })

  it('keeps the column order strict, even for zero rows', () => {
    const expected = table(['name', 'rank'])
    expect(compareResults(expected, table(['NAME', 'Rank'])).equal).toBe(true)
    const moved = compareResults(expected, table(['rank', 'name']))
    expect(moved.equal).toBe(false)
    expect(moved.left.columns).toEqual([0, 1])
    expect(moved.summary).toMatch(/order/)
    const diff = compareResults(expected, table(['name', 'name']))
    expect(diff.left.columns).toEqual([1])
    expect(diff.right.columns).toEqual([1])
  })

  it('counts occurrences and enforces row order only when requested', () => {
    const wanted = column('A', 'A', 'B')
    const reversed = column('B', 'A', 'A')
    expect(compareResults(wanted, reversed).equal).toBe(true)
    expect(compareResults(wanted, reversed, true).right.rows.get(0)).toBe('Out of order')
    const diff = compareResults(wanted, column('A', 'B', 'B'))
    expect(diff.left.rows.get(1)).toBe('Missing')
    expect(diff.right.rows.get(2)).toBe('Extra')
    expect(compareResults(wanted, column()).left.rows.size).toBe(3)
  })

  it('keeps NULL, empty text, literal NULL and numeric types distinct', () => {
    const values = [null, '', 'NULL', 1, '1', Infinity, -Infinity]
    for (const a of values) for (const b of values) {
      expect(compareResults(column(a), column(b)).equal).toBe(a === b)
      expect(compareResults(column(a), column(b), true).equal).toBe(a === b)
    }
  })
})
