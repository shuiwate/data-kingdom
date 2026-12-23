import { defaults, fresh, SETTINGS, STORE, type Prefs, type RecordBook } from '../state'
import { missions, notes, spells, type Word } from '../world'

type Fields = Record<string, unknown>
const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isWord = (value: unknown): value is Word => spells.some(([key]) => key === value)
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

// 缺字段的旧档可以补全。类型损坏时仅在内存里恢复可读字段，不回写原件。
function readBook(data: Fields, protect: () => void): RecordBook {
  const initial = fresh()
  const book = { ...initial, ...data }
  function counter(value: unknown, max = Number.MAX_SAFE_INTEGER) {
    if (value === undefined) return 0
    if (count(value) && value <= max) return value
    protect()
    return 0
  }
  function entries(value: unknown) {
    if (isObject(value)) return Object.entries(value)
    if (value !== undefined) protect()
    return []
  }
  function errors(value: unknown) {
    return Object.fromEntries(entries(value).filter(([key, n]) => {
      if (Object.hasOwn(notes, key) && count(n)) return true
      protect()
      return false
    }))
  }

  for (const key of ['started', 'solo'] as const) {
    if (typeof book[key] !== 'boolean') {
      book[key] = initial[key]
      protect()
    }
  }
  if (!isWord(book.last)) {
    book.last = initial.last
    protect()
  }
  book.current = counter(data.current, missions.length - 1)
  const best = book.best
  if (!Array.isArray(best) || best.length > missions.length) protect()
  book.best = missions.map((_, i) => Array.isArray(best) ? counter(best[i], 3) : 0)
  book.drafts = {}
  for (const [key, draft] of entries(data.drafts)) {
    const i = Number(key)
    if (!count(i) || i >= missions.length || String(i) !== key || !isObject(draft) || typeof draft.input !== 'string') {
      protect()
      continue
    }
    const hints = draft.hints === undefined ? [] : draft.hints
    const validHints = Array.isArray(hints) ? hints.filter(n => count(n) && n < 3) : []
    if (!Array.isArray(hints) || validHints.length !== hints.length) protect()
    book.drafts[i] = { ...draft, input: draft.input, hints: validHints, fails: counter(draft.fails) }
  }
  book.errors = errors(data.errors)
  book.stats = {}
  for (const [key, stats] of entries(data.stats)) {
    if (!isWord(key) || !isObject(stats)) {
      protect()
      continue
    }
    book.stats[key] = {
      ...stats,
      casts: counter(stats.casts),
      passes: counter(stats.passes),
      errors: errors(stats.errors),
    }
  }
  return book
}

function readPrefs(data: Fields, protect: () => void): Prefs {
  const prefs = { ...defaults, ...data }
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = data[key]
    if (value === undefined) continue
    if (typeof value !== typeof fallback ||
        (key === 'volume' && (!count(value) || value > 100)) ||
        (key === 'quality' && !['auto', 'full', 'lite'].includes(String(value)))) {
      Object.assign(prefs, { [key]: fallback })
      protect()
    }
  }
  // Earlier builds wrote a complete muted settings object on every first visit.
  // Only migrate an exact, unmarked factory snapshot. Preserve custom profiles.
  if (data.sound === false && data.soundChosen === undefined) {
    const legacy = Object.keys(defaults).filter(key => key !== 'soundChosen')
    const factory = Object.keys(data).length === legacy.length && legacy.every(key => {
      if (key === 'sound') return true
      if (key === 'volume') return data.volume === 40 || data.volume === 60
      return data[key] === defaults[key as keyof Prefs]
    })
    prefs.sound = factory
    prefs.soundChosen = !factory
  }
  return prefs
}

// 每个键独立读取和保存。只允许覆盖本页成功读取的版本或用户确认重置的学习记录。
function openSlot<T>(key: string, decode: (data: Fields, protect: () => void) => T) {
  let expected: string | null = null
  let overwrite = false
  let value: T
  try {
    const raw = localStorage.getItem(key)
    const parsed: unknown = raw === null ? {} : JSON.parse(raw)
    expected = raw
    const protect = () => { expected = null }
    if (!isObject(parsed)) protect()
    value = decode(isObject(parsed) ? parsed : {}, protect)
  } catch {
    // 首次读取被拒后，重试只能写入空位，避免覆盖从未见过的记录。
    expected = null
    value = decode({}, () => {})
  }
  return {
    value,
    allowReset() { overwrite = true },
    save(next: T) {
      try {
        const current = localStorage.getItem(key)
        if (!overwrite && current !== expected) return 'protected'
        const serialized = JSON.stringify(next)
        if (serialized !== current) localStorage.setItem(key, serialized)
        expected = serialized
        overwrite = false
        return 'saved'
      } catch {
        return 'unavailable'
      }
    },
  }
}

export function openStorage() {
  const progress = openSlot(STORE, readBook)
  const settings = openSlot(SETTINGS, readPrefs)
  return {
    book: progress.value,
    prefs: settings.value,
    resetBook() {
      progress.allowReset()
      return fresh()
    },
    save(book: RecordBook, prefs: Prefs) {
      const result = progress.save(book)
      const preferences = settings.save(prefs)
      const unsaved = result !== 'saved'
      let saveWarning = ''
      if (result === 'protected') saveWarning = 'This save is unreadable or has changed. The original is intact. Progress was not saved. Keep this tab open.'
      else if (unsaved) saveWarning = 'Browser storage unavailable. Progress was not saved. Keep this tab open.'
      else if (preferences !== 'saved') saveWarning = 'Sound and display preferences were not saved. Progress was saved.'
      return { unsaved, saveWarning }
    },
  }
}
