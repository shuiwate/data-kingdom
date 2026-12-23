import type { QueryExecResult } from 'sql.js'

export type RowMark = 'Missing' | 'Extra' | 'Out of order' | 'Different value'
type Marks = { columns: number[]; rows: Map<number, RowMark> }

// Match names once before looking at positions. An extra column can shift a correct one.
function unmatched(names: string[], other: string[]) {
  const available = new Map<string, number>()
  for (const name of other) available.set(name, (available.get(name) ?? 0) + 1)
  return names.flatMap((name, index) => {
    const count = available.get(name)
    if (!count) return [index]
    available.set(name, count - 1)
    return []
  })
}

function rowKey(row: QueryExecResult['values'][number]) {
  // SQLite can return infinity. Plain JSON would serialize it as NULL.
  return JSON.stringify(row, (_, v) =>
    typeof v === 'number' && !Number.isFinite(v) ? { number: String(v) } : v)
}

// The judge and both tables share one comparison. Never pair unrelated rows by index.
export function compareResults(expected: QueryExecResult, actual: QueryExecResult, ordered = false) {
  const names = expected.columns.map(name => name.toLowerCase())
  const returned = actual.columns.map(name => name.toLowerCase())
  const left: Marks = { columns: unmatched(names, returned), rows: new Map() }
  const right: Marks = { columns: unmatched(returned, names), rows: new Map() }
  const result = (summary: string) => ({ left, right, summary, equal: !summary })
  if (left.columns.length || right.columns.length) {
    const counts = 'Expected columns: ' + expected.columns.length + '. Actual: ' + actual.columns.length + '. '
    const missing = left.columns.map(i => expected.columns[i])
    const extra = right.columns.map(i => actual.columns[i])
    return result(counts + [
      missing.length && 'Missing columns: ' + missing.join(', ') + '.',
      extra.length && 'Extra columns: ' + extra.join(', ') + '.',
      'Check the SELECT list.',
    ].filter(Boolean).join(' '))
  }
  const moved = names.flatMap((name, i) => name !== returned[i] ? [i] : [])
  if (moved.length) {
    left.columns = moved
    right.columns = moved
    return result('Column order differs. Reorder the SELECT list to match the objective.')
  }

  // Match each occurrence once, including repeated values, NULLs and numeric types.
  const positions = new Map<string, number[]>()
  actual.values.forEach((row, i) => {
    const key = rowKey(row)
    const list = positions.get(key) ?? []
    list.push(i)
    positions.set(key, list)
  })
  const missing: number[] = []
  expected.values.forEach((row, i) => {
    if (positions.get(rowKey(row))?.shift() === undefined) missing.push(i)
  })
  const extra = Array.from(positions.values()).flat()
  if (ordered) {
    const orderOnly = !missing.length && !extra.length
    const len = Math.max(expected.values.length, actual.values.length)
    for (let i = 0; i < len; i++) {
      const a = expected.values[i], b = actual.values[i]
      if (a && b && rowKey(a) === rowKey(b)) continue
      const mark = orderOnly ? 'Out of order' : 'Different value'
      if (a) left.rows.set(i, b ? mark : 'Missing')
      if (b) right.rows.set(i, a ? mark : 'Extra')
    }
    if (left.rows.size || right.rows.size) {
      return result(orderOnly ? 'Row order differs. Check ORDER BY and the sort direction.' : 'Rows are compared by position. Check values, count and order.')
    }
  } else {
    missing.forEach(i => left.rows.set(i, 'Missing'))
    extra.forEach(i => right.rows.set(i, 'Extra'))
    if (missing.length || extra.length) {
      const details = [missing.length && 'Missing rows: ' + missing.length, extra.length && 'Extra rows: ' + extra.length]
      return result(details.filter(Boolean).join(', ') + '. Check filters, values and duplicates.')
    }
  }
  return result('')
}
