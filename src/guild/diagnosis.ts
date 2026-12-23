import type {Compiled,Problem} from './compiler'
import type {Verdict} from './judge'
import {spellWord} from './world'
import {compareResults} from './comparison'

// Presentation keys only. Save files and book links still use the ten engine codes.
export const feedback = {
  DELETE_WITHOUT_WHERE: ['Unbound Purge', 'The spell has no boundary.', 'DELETE without WHERE removes every row.', 'Add WHERE after the table name to select only the rows to delete.'],
  UPDATE_WITHOUT_WHERE: ['Unbound Change', 'The ink will reach every line.', 'UPDATE without WHERE changes every row.', 'Add WHERE after SET to select the rows to change.'],
  FULL_TABLE_DML: ['Unstable Ward', 'The ward surrounds the entire vault.', 'The WHERE condition matches every row.', 'Narrow the condition and check how many rows it affects.'],
  DML_RANGE_UNVERIFIED: ['Uncharted Boundary', 'The Mirror cannot see the edge of this spell.', 'The condition cannot be previewed safely. Nothing was written.', 'Compare id, owner or power to a constant after WHERE.'],
  FORBIDDEN_DROP: ['Sealed Ring', 'The rune that removes a table is sealed.', 'DROP TABLE removes the structure and all its rows.', 'Only Trial 12 permits dropping old_log. Back up first, then verify the row count and name.'],
  OUT_OF_SCOPE: ['Out of Bounds', 'This spell reaches beyond the trial.', 'The target, operation or statement is outside the permitted scope.', 'Check the task and table name. Write one statement at a time.'],
  CLAUSE_ORDER: ['Tangled Runes', 'The runes are out of sequence.', 'The SQL clauses are in the wrong order.', 'Follow the spell circle. Move whole clauses and put FROM before WHERE.'],
  MISSING_REQUIRED_CLAUSE: ['Lost Source', 'The spell has no source.', 'This trial requires FROM.', 'Add FROM after the selected columns, then name the table in the quest.'],
  UNKNOWN_SPELL: ['Unknown Spell', 'This rune is missing from the Grimoire.', 'The spell name inside the brackets is unknown.', 'Check the name inside 【】 or use the SQL keyword.'],
  UNKNOWN_IDENTIFIER: ['Unknown Inscription', 'The roster has no such inscription.', 'The table or column is missing from the current source.', 'Check the source table and column names in the schema.'],
  SYNTAX_ERROR: ['Broken Spell', 'The incantation breaks off.', 'The engine could not parse or run the statement.', 'Look just before the error for missing values, commas, parentheses or quotes.'],
  AMBIGUOUS_COLUMN: ['Ambiguous Column', 'Two names answer the same call.', 'More than one table has a column with this name.', 'Use the table name to identify the column, as in villagers.id.'],
  AGGREGATE_GROUP_MISMATCH: ['Unbound Stars', 'Power from different keepers has pooled together.', 'SUM combines all owners into one total.', 'Add GROUP BY owner after FROM for one row per keeper.'],
  RESULT_LIMIT: ['Too Many Rows', 'The roster has overflowed the scroll.', 'The result exceeds 200 rows. No partial result was graded.', 'Check your source tables and filters. Use LIMIT for a smaller preview.'],
  QUERY_TIMEOUT: ['Mana Overload', 'The spell has stopped. Your draft is safe.', 'The query timed out. No grade or failed attempt was recorded.', 'Try a smaller query, then test again.'],
  ENGINE_START_FAILED: ['Sleeping Mirror', 'The Mirror has not awakened.', 'The local SQL engine did not load. Nothing was graded.', 'Keep this tab open. Retry loading and check your draft again.'],
  DUPLICATE_PRIMARY_KEY: ['Duplicate Key', 'Another crystal bears that number.', 'Each crystals.id primary key must be unique.', 'Check the existing IDs and correct the id in VALUES.'],
  RESULT_MISMATCH: ['Spell Mismatch', 'Your spell revealed a different result.', 'The statement ran but missed the target.', 'Check the main spell and columns, then compare rows and sort order.'],
  SELECT_ALL_COLUMNS: ['Too Much Light', 'The whole roster came into view.', 'SELECT * returns all columns. You can still run it.', 'Replace * with the columns you need.'],
  INSERT_WITHOUT_COLUMNS: ['Check the Order', 'Each value needs its proper place.', 'INSERT omits the column list. You can still run it.', 'List the columns after the table name in the same order as VALUES.'],
} as const
export type Explanation = readonly [title: string, story: string, fact: string, next: string]

// Keep the original engine/statistics keys. Specialize only when this run supplies evidence.
export function explain(id: number, code: keyof typeof feedback, issue?: Problem, value?: Verdict, compiled?: Compiled): Explanation {
  const standard = feedback[code]
  if (code === 'QUERY_TIMEOUT' && compiled) {
    const steps = ['Reduce the number of rows to process.']
    if (/^WITH\s+RECURSIVE\b/i.test(compiled.sql)) steps.push('Check when the recursion stops.')
    if (compiled.keys.includes('JOIN')) steps.push('Check how the JOIN matches rows.')
    steps.push('Test again before casting.')
    return [standard[0], standard[1], standard[2], steps.join(' ')]
  }
  if (id !== 0) return standard
  if (code === 'UNKNOWN_IDENTIFIER' && issue) {
    const name = issue.message.match(/no such (?:table|column): (.+)$/i)?.[1]
    if (name && issue.code === 'TABLE') return [
      'Unknown Source', 'The owl cannot find that ledger.',
      'SQLite could not find the table “' + name + '”.',
      'Check the table name after FROM against the quest scroll.',
    ]
    if (name && issue.code === 'COLUMN') return [
      'Unknown Inscription', 'The roster has no such inscription.',
      'The column “' + name + '” is unavailable in this query.',
      'Open Table schema and check the spelling of each column in your query.',
    ]
  }
  if (code === 'RESULT_MISMATCH' && value?.pass === false) {
    const diff = compareResults(value.wanted, value.result)
    if (!diff.equal) {
      const columns = diff.left.columns.length || diff.right.columns.length
      return [
        standard[0], standard[1], diff.summary,
        columns ? 'Keep only the requested column in SELECT. Leave the table after FROM.'
          : 'Return each villager once. Check whether a filter removed names or a join repeated them.',
      ]
    }
  }
  return standard
}

export function diagnosis(id:number,c:Compiled,issue?:Problem,v?:Verdict): keyof typeof feedback|undefined {
  if(!issue){
    if(v?.pass===false){
      if(id===5 && v.result?.values.length===1 && v.wanted && v.wanted.values.length>1 &&
         /^SELECT\s+owner\s*,\s*SUM\s*\(\s*power\s*\)(\s+AS\s+\w+)?\s+FROM\s+crystals$/i.test(c.sql))
        return 'AGGREGATE_GROUP_MISMATCH'
      return 'RESULT_MISMATCH'
    }
    if(c.warning) return c.primary==='INSERT'?'INSERT_WITHOUT_COLUMNS':'SELECT_ALL_COLUMNS'
    return
  }
  switch(issue.code) {
    case 'RANGE':
      if(!c.keys.includes('WHERE')) return c.primary==='DELETE'?'DELETE_WITHOUT_WHERE':'UPDATE_WITHOUT_WHERE'
      return v?.total!==undefined && v.total===v.affected?'FULL_TABLE_DML':'DML_RANGE_UNVERIFIED'
    case 'ORDER': return 'CLAUSE_ORDER'
    case 'SEAL':return 'FORBIDDEN_DROP'
    case 'SCOPE':return issue.reason === 'row-limit' ? 'RESULT_LIMIT' : 'OUT_OF_SCOPE'
    case 'TIMEOUT':return /start|load|启动|加载/i.test(issue.message)?'ENGINE_START_FAILED':'QUERY_TIMEOUT'
    case 'AMBIGUOUS':return 'AMBIGUOUS_COLUMN'
    case 'TABLE':return c.keys.includes('FROM')||/no such table/i.test(issue.message)?'UNKNOWN_IDENTIFIER':'MISSING_REQUIRED_CLAUSE'
    case 'COLUMN':return 'UNKNOWN_IDENTIFIER'
    default:
      if(/UNIQUE constraint failed: crystals\.id/i.test(issue.message))return 'DUPLICATE_PRIMARY_KEY'
      if([...c.sql.replace(/'(?:''|[^'])*'/g,'').matchAll(/【([^】]+)】/g)].some(m=>!spellWord(m[1])))return 'UNKNOWN_SPELL'
      return 'SYNTAX_ERROR'
  }
}
