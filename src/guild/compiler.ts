import { arcs, mainSpells, missions, notes, spells, spellWord, type Issue, type Word } from './world'

export type Problem = { code: Issue; message: string; line?: number; reason?: 'row-limit' }
export type Compiled = {
  sql: string
  lines: string[]
  keys: Word[]
  words: (Word | undefined)[]
  primary: Word
  warning: string
  problem?: Problem
  filter?: string
}

export function diagnose(message: string): Problem {
  const code = /ambiguous column/i.test(message)
    ? 'AMBIGUOUS'
    : /no such table/i.test(message)
      ? 'TABLE'
      : /no such column|has no column/i.test(message)
        ? 'COLUMN'
        : 'SYNTAX'
  return { code, message: notes[code][1] + ' ' + message }
}

const phrases = spells
  .map((s) => s[0])
  .join('|')
  .replaceAll(' ', '\\s+')
const matcher = new RegExp('\\b(' + phrases + ')\\b', 'gi')
const quoted = /'(?:''|[^'])*'|"(?:""|[^"])*"|\[[^\]]*\]|`[^`]*`/g

const spellTokens = new RegExp(quoted.source + '|【([^】]+)】', 'g')

// Expand complete tokens across the whole draft. A quoted value can span lines.
function expandSpells(input: string) {
  return input.replace(spellTokens, (text, name: string | undefined, offset: number) => {
    if (!name) return text
    const keyword = spellWord(name)
    if (!keyword) return text
    const before = offset > 0 && !/\s/.test(input[offset - 1]) ? ' ' : ''
    const after = /\s/.test(input[offset + text.length] ?? '') ? '' : ' '
    return before + keyword + after
  })
}

const maskLiterals = (sql: string) =>
  sql.replace(quoted, value => value.slice(0, -1).replace(/[^\n]/g, ' ') + '?')

export function compile(input: string, id: number, confirmed = false): Compiled {
  const expanded = expandSpells(input)
  const lines = expanded.split('\n').map(line => line.trim())
  const sql = expanded.trim().replace(/;\s*$/, '').trim()
  const mask = maskLiterals(sql)
  const tokens = Array.from(mask.matchAll(matcher), (m) => ({
    word: m[0].toUpperCase().replace(/\s+/g, ' ') as Word,
    pos: m.index!,
  }))
  const keys = [...new Set(tokens.map((t) => t.word))]
  const primary = mainSpells.find((s) => keys.includes(s[0]))?.[0] ?? 'SELECT'
  const words = maskLiterals(expanded).split('\n').map((line) => line.match(matcher)?.[0]?.replace(/\s+/g, ' ').toUpperCase() as Word | undefined)
  const warning = /\bselect\s+(?:distinct\s+)?(?:\w+\.)?\*/i.test(mask)
    ? 'Caution · * returns every column. Choose only the columns you need.'
    : /^insert\s+into\s+\w+\s+values\b/i.test(mask)
      ? 'Caution · Without a column list, values must follow the table’s column order.'
      : ''
  const out: Compiled = { sql, lines, words, keys, primary, warning }
  const stop = (code: Issue, message: string = notes[code][1], line?: number) => ({
    ...out,
    problem: { code, message, line },
  })
  if (!sql) return stop('SYNTAX', 'Choose a spell card or type a SQL statement.')
  if (/['";[\]`]|--|\/\*|【|】/.test(mask) || mask.includes('\0') || sql.length > 5000)
    return stop('SYNTAX', 'Write one statement. Check quotes and spell names, and remove comments and extra semicolons.')
  if (
    /\b(?:attach|detach|pragma|vacuum|trigger|randomblob|zeroblob|load_extension|printf|format)\b/i.test(mask)
  )
    return stop('SCOPE')
  const op = mask.match(/^(\w+)/)?.[0].toUpperCase()
  if (keys.includes('DROP')) {
    if (id !== 11 || !/^DROP\s+TABLE\s+old_log$/i.test(sql)) return stop('SEAL')
    if (!confirmed) return stop('SEAL', 'Back up this trial, verify the row count and enter the table name.')
    return out
  }
  if (op === 'SELECT' || op === 'WITH') {
    if (keys.some((k) => ['INSERT', 'UPDATE', 'DELETE', 'CREATE'].includes(k))) return stop('SCOPE')
    if (op === 'SELECT' && !/\(\s*SELECT\b|\b(?:UNION|INTERSECT|EXCEPT)\b/i.test(mask)) {
      let rank = -1
      for (const { word, pos } of tokens) {
        const next = arcs.indexOf(word)
        if (next === -1) continue
        if (next < rank)
          return stop(
            'ORDER',
            notes.ORDER[1] + ' ' + arcs.join(' → '),
            input.split('\n').findIndex((l) => l.trim()) + mask.slice(0, pos).split('\n').length - 1,
          )
        rank = next
      }
    }
    if (!keys.includes('FROM') && id < 7) return stop('TABLE', 'Missing FROM. Use 【Trace】 to name the table.')
    return out
  }
  if (op === 'UPDATE' || op === 'DELETE') {
    if (!keys.includes('WHERE')) return stop('RANGE', 'Missing WHERE. Add 【Ward】 to limit the target rows.')
    if (!/^(?:UPDATE\s+crystals\s+SET\s+|DELETE\s+FROM\s+crystals\s+WHERE\b)/i.test(sql)) return stop('SCOPE')
    const where = tokens.find((t) => t.word === 'WHERE')!
    out.filter = sql.slice(where.pos + 5).trim()
    if (!out.filter) return stop('SYNTAX', 'Add a condition after WHERE.')
    // The preview and the write must evaluate exactly the same deterministic predicate.
    const condition = mask
      .slice(where.pos + 5)
      .replace(/\b(?:crystals|id|owner|power|and|or|not|in|is|null|like|between|true|false)\b/gi, '')
    if (
      /[^\s?0-9(),.<>=!+-]/.test(condition) ||
      /\b(?:select|from|join|returning|limit|order|with)\b/i.test(
        mask.slice(mask.search(/\b(?:SET|WHERE)\b/i)),
      )
    )
      return stop('RANGE', 'Compare id, owner or power to a constant. You may use AND, OR, IN or LIKE.')
  }
  if (missions[id].cards[0] !== op) return stop('SCOPE')
  if (op === 'CREATE' && !/^create\s+table\s+beacons\s*\([^()]*\)$/i.test(sql))
    return stop('SCOPE', 'Create only the beacons table. Define its columns in parentheses.')
  if (op === 'INSERT' && !/^insert\s+into\s+crystals\s*(?:\([^()]*\)\s*)?values\s*\([^()]*\)$/i.test(sql))
    return stop('SCOPE', 'Use INSERT INTO crystals … VALUES (…) to add one row.')
  return out
}
