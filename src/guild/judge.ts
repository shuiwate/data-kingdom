import type { Database, SqlJsStatic, QueryExecResult } from 'sql.js'
import { compile, diagnose } from './compiler'
import { compareResults } from './comparison'
import type { Evidence, Request, Verdict } from './types/engine'
import { missions, seed } from './world'

export type { Request, Verdict } from './types/engine'

const maxRows = 200
class RowLimitError extends Error {}

function table(db: Database, sql: string): QueryExecResult {
  const stmt = db.prepare(sql)
  try {
    const columns = stmt.getColumnNames()
    const values: QueryExecResult['values'] = []
    while (stmt.step()) {
      if (values.length >= maxRows) throw new RowLimitError()
      values.push(stmt.get())
    }
    return { columns, values }
  } finally {
    stmt.free()
  }
}

function run(db: Database, sql: string, op: string) {
  if (op === 'SELECT') {
    db.run('PRAGMA query_only=ON')
    return table(db, sql)
  }
  table(db, sql)
  if (op === 'CREATE')
    return table(
      db,
      "SELECT name, upper(type) AS type, pk, [notnull], dflt_value FROM pragma_table_info('beacons')",
    )
  if (op === 'DROP')
    return table(
      db,
      "SELECT COUNT(*) AS old_log_remaining FROM sqlite_master WHERE type='table' AND name='old_log'",
    )
  return table(db, 'SELECT id, owner, power FROM crystals ORDER BY id')
}

// Every check has an independent, disposable in-memory database.
export function judge(SQL: SqlJsStatic, { id, input, mode, confirmed }: Request): Verdict {
  const db = new SQL.Database()
  try {
    db.run(seed)
    if (mode === 'backup' && id !== 11)
      return { issue: { code: 'SEAL', message: 'Backups are available only in the Void.' } }
    if (mode === 'backup')
      return { total: Number(table(db, 'SELECT count(*) FROM old_log').values[0][0]), snapshot: db.export() }
    const mission = missions[id]
    const c = compile(input, id, confirmed && mode === 'cast')
    const range: Evidence = {}
    if (c.problem) {
      if (c.problem.code === 'RANGE' && !c.keys.includes('WHERE') &&
          /^(?:update\s+crystals\s+set\b|delete\s+from\s+crystals\s*$)/i.test(c.sql)) {
        const total = Number(table(db, 'SELECT count(*) FROM crystals').values[0][0])
        return { issue: c.problem, affected: total, total }
      }
      // A rejected predicate is unknown. Do not preview it or report a made-up count.
      return { issue: c.problem }
    }
    if (c.filter) {
      try {
        range.total = Number(table(db, 'SELECT count(*) FROM crystals').values[0][0])
        range.affected = Number(table(db, 'SELECT count(*) FROM crystals WHERE ' + c.filter).values[0][0])
      } catch {
        return { issue: { code: 'RANGE', message: 'Cannot verify the affected rows. Check the WHERE condition.' } }
      }
      if (range.affected === range.total)
        return {
          ...range,
          issue: { code: 'RANGE', message: 'This affects the entire table. Narrow the WHERE condition.' },
        }
    }
    if (mode === 'probe') {
      db.prepare(c.sql).free()
      return range
    }
    const start = performance.now()
    const before = ['INSERT','UPDATE','DELETE'].includes(c.primary)
      ? table(db, 'SELECT id, owner, power FROM crystals ORDER BY id').values : undefined
    const result = run(db, c.sql, c.primary)
    if (before) {
      const byId = new Map(before.map(row=>[row[0],row]))
      const removed = before.filter(row=>!result.values.some(r=>r[0]===row[0]))
      const changes = result.values.flatMap(row=>{
        const prev=byId.get(row[0])
        if(!prev)return ['+ Added id '+row[0]]
        return row.flatMap((cell,i)=>cell===prev[i]?[]:['id '+row[0]+' · '+result.columns[i]+' '+prev[i]+' → '+cell])
      })
      range.evidence = [...changes,...removed.map(r=>'− Removed id '+r[0]),'Rows remaining · '+result.values.length].join(' · ')
    } else if(c.primary==='CREATE') range.evidence='Created beacons · 0 rows'
    else if(c.primary==='DROP') range.evidence='Dropped old_log · Backup created'
    const time = Math.round((performance.now() - start) * 10) / 10
    if (mode === 'try') return { ...range, result, time }
    const reference = new SQL.Database()
    try {
      reference.run(seed)
      const wanted = run(reference, mission.answer, mission.cards[0])
      const pass = c.primary === mission.cards[0] && compareResults(wanted, result, mission.ordered).equal
      const score = pass ? { pass, wanted: undefined } : { pass, wanted }
      return { ...range, result, time, ...score }
    } finally {
      reference.close()
    }
  } catch (error) {
    if (error instanceof RowLimitError) {
      return { issue: { code: 'SCOPE', reason: 'row-limit',
        message: `More than ${maxRows} rows returned. Narrow your query and try again.` } }
    }
    return { issue: diagnose((error as Error).message) }
  } finally {
    db.close()
  }
}
