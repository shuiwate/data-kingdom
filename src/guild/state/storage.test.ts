import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaults, fresh, mastery, next, rank, SETTINGS, startDraft, STORE, sum } from '../state'
import { openStorage } from './storage'

const legacy = {
  started: true,
  best: [3, 1],
  current: 2,
  drafts: { 2: { input: '【探测咒】name, rank\n【溯源咒】villagers', hints: [0] } },
  stats: { SELECT: { casts: 3, passes: 2, errors: { DIFF: 1 } } },
  errors: { DIFF: 1 },
  legacy: 'kept',
}

describe('公会 v1 本地存档', () => {
  const records = new Map<string, string>()
  beforeEach(() => {
    records.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => records.get(key) ?? null,
      setItem: (key: string, text: string) => records.set(key, text),
    })
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('新档在首次保存时创建两个独立的键，默认开声', () => {
    const storage = openStorage()
    expect(records.size).toBe(0)
    expect(storage.save(storage.book, storage.prefs)).toEqual({ unsaved: false, saveWarning: '' })
    expect(records.get('data-kingdom.v1')).toBe(JSON.stringify(fresh()))
    expect(records.get('data-kingdom.v1.preferences')).toBe(JSON.stringify(defaults))
    expect(storage.prefs.sound).toBe(true)
    expect(storage.prefs.soundChosen).toBe(false)
    expect(storage.prefs.volume).toBe(60)
  })

  it.each([40, 60])('只把旧版未选择过的默认静音档迁移为开启，原音量 %i 保留', volume => {
    const old: Partial<typeof defaults> = { ...defaults, sound: false, volume }
    delete old.soundChosen
    records.set(SETTINGS, JSON.stringify(old))
    const storage = openStorage()
    expect(storage.prefs).toMatchObject({ sound: true, volume })
    storage.save(storage.book, { ...storage.prefs, sound: false, soundChosen: true })
    expect(openStorage().prefs.sound).toBe(false)
  })

  it('偏好缺失、主动静音和重置设置分别处理，不改进度', () => {
    records.set(SETTINGS, JSON.stringify({ volume: 54 }))
    const initial = openStorage()
    expect(initial.prefs.sound).toBe(true)
    initial.save({ ...initial.book, started: true }, { ...initial.prefs, sound: false, soundChosen: true })
    const muted = openStorage()
    expect(muted.prefs.sound).toBe(false)
    muted.save(muted.book, defaults)
    const restored = openStorage()
    expect(restored.book.started).toBe(true)
    expect(restored.prefs).toMatchObject({ sound: true, volume: 60, soundChosen: false })
  })

  it('保留旧版自定义静音档', () => {
    records.set(SETTINGS, JSON.stringify({ sound: false, volume: 25 }))
    expect(openStorage().prefs).toMatchObject({ sound: false, volume: 25 })
  })

  it.each([0, 25, 40, 100])('保留已存的音量 %i 和环境音开关', volume => {
    records.set(SETTINGS, JSON.stringify({ sound: true, ambient: false, volume }))
    const storage = openStorage()
    expect(storage.prefs).toMatchObject({ sound: true, ambient: false, volume })
    storage.save(storage.resetBook(), storage.prefs)
    expect(openStorage().prefs).toEqual(storage.prefs)
  })

  it('补齐旧档缺项并保留草稿、星数、熟练度和扩展字段，确认重置仅清除进度', () => {
    records.set(STORE, JSON.stringify(legacy))
    records.set(SETTINGS, JSON.stringify({ quiet: true, anotherSetting: 'kept' }))
    records.set('course', 'untouched')
    const storage = openStorage()
    expect(storage.book).toMatchObject({
      ...legacy,
      best: [3, 1, ...Array(10).fill(0)],
      drafts: { 2: { ...legacy.drafts[2], fails: 0 } },
    })
    expect(next(storage.book)).toBe(2)
    expect(mastery(storage.book, 'SELECT')).toBe('Learned')
    expect(storage.prefs).toEqual({ ...defaults, quiet: true, anotherSetting: 'kept' })
    storage.save(storage.book, storage.prefs)
    expect(openStorage().book).toEqual(storage.book)
    expect(JSON.parse(records.get(STORE)!).drafts[2].fails).toBe(0)
    storage.save(storage.resetBook(), storage.prefs)
    expect(openStorage().book).toEqual(fresh())
    expect(openStorage().prefs).toEqual(storage.prefs)
    expect(records.get('course')).toBe('untouched')
  })

  it('restores trial 01, clears only its draft on replay, and preserves settings on full reset', () => {
    const storage = openStorage()
    const prefs = { ...defaults, quiet: true }
    const book = fresh()
    book.started = true
    book.best[0] = 3
    book.current = 1
    book.drafts[0] = { input: 'SELECT name FROM villagers', hints: [], fails: 1 }
    book.drafts[1] = { ...startDraft(1), fails: 2 }
    storage.save(book, prefs)
    const revisited = openStorage()
    expect(next(revisited.book)).toBe(1)
    expect(rank(sum(revisited.book.best)).xp).toBe(60)
    expect(revisited.book.drafts[0]).toEqual(book.drafts[0])
    revisited.book.drafts[0] = startDraft(0)
    revisited.save(revisited.book, prefs)
    const replay = openStorage()
    expect(replay.book.drafts[0]).toEqual({ input: '【Reveal】*\n【Trace】villagers', hints: [], fails: 0 })
    expect(replay.book.drafts[1]).toEqual(book.drafts[1])
    expect(replay.book.best[0]).toBe(3)
    replay.save(replay.resetBook(), prefs)
    expect(openStorage().book).toEqual(fresh())
    expect(openStorage().prefs).toEqual(prefs)
  })

  it('满星旧档保留最后一关和全部经验', () => {
    records.set(STORE, JSON.stringify({ ...legacy, best: Array(12).fill(3) }))
    const { book } = openStorage()
    expect(next(book)).toBe(11)
    expect(rank(sum(book.best))).toMatchObject({ level: 8, xp: 720 })
  })

  it.each(['{', 'null', '[]', '7'])('损坏的存档 %s 在重试后仍受保护，确认重置后可正常写入', raw => {
    records.set(STORE, raw)
    const storage = openStorage()
    expect(storage.book).toEqual(fresh())
    expect(storage.save(storage.book, storage.prefs).unsaved).toBe(true)
    expect(storage.save({ ...storage.book, started: true }, storage.prefs).saveWarning).toContain('original is intact')
    expect(records.get(STORE)).toBe(raw)
    expect(storage.save(storage.resetBook(), storage.prefs).unsaved).toBe(false)
    expect(records.get(STORE)).toBe(JSON.stringify(fresh()))
  })

  it('局部损坏时内存保留可用字段，过滤无效错误码和不可用草稿', () => {
    const raw = JSON.stringify({
      ...legacy, best: [3, 7], last: 1, current: 17, solo: 'false',
      stats: { SELECT: { casts: 1 }, OTHER: {} }, errors: { OTHER: 4, TABLE: 1 },
      drafts: { 2: { input: 'SELECT', hints: [1, 4], fails: -1 }, 3: { input: null } },
    })
    records.set(STORE, raw)
    const storage = openStorage()
    const { book } = storage
    expect(book).toMatchObject({ last: 'SELECT', current: 0, solo: false })
    expect(sum(book.best)).toBe(3)
    expect(book.errors).toEqual({ TABLE: 1 })
    expect(book.stats).toEqual({ SELECT: { casts: 1, passes: 0, errors: {} } })
    expect(book.drafts).toEqual({ 2: { input: 'SELECT', hints: [1], fails: 0 } })
    expect(storage.save(book, storage.prefs).unsaved).toBe(true)
    expect(records.get(STORE)).toBe(raw)
  })

  it('偏好损坏不阻止进度保存，非法声音值回退到默认值且原档受保护', () => {
    const raw = JSON.stringify({ sound: 'false', quiet: true, volume: 140 })
    records.set(SETTINGS, raw)
    const storage = openStorage()
    expect(storage.prefs).toEqual({ ...defaults, quiet: true })
    const result = storage.save({ ...storage.book, started: true }, storage.prefs)
    expect(result.unsaved).toBe(false)
    expect(result.saveWarning).toContain('preferences were not saved')
    expect(openStorage().book.started).toBe(true)
    expect(records.get(SETTINGS)).toBe(raw)
  })

  it('首次读取被拒时，恢复权限后也不自动覆盖已存在的记录', () => {
    const raw = JSON.stringify(legacy)
    records.set(STORE, raw)
    const read = vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    const storage = openStorage()
    expect(storage.save(storage.book, storage.prefs).saveWarning).toContain('storage unavailable')
    read.mockRestore()
    expect(storage.save(storage.book, storage.prefs).unsaved).toBe(true)
    expect(records.get(STORE)).toBe(raw)
  })

  it('第二个标签页保存后，旧页面及其重试都不覆盖新进度', () => {
    records.set(STORE, JSON.stringify(legacy))
    const first = openStorage()
    const second = openStorage()
    const newer = { ...second.book, best: [3, 3, ...second.book.best.slice(2)] }
    expect(second.save(newer, second.prefs).unsaved).toBe(false)
    expect(first.save(first.book, first.prefs).unsaved).toBe(true)
    expect(first.save(first.book, first.prefs).saveWarning).toContain('has changed')
    expect(openStorage().book).toEqual(newer)
  })

  it('配额恢复后直接保存内存快照，不重复计分', () => {
    const storage = openStorage()
    const passed = { ...storage.book, best: [3, ...storage.book.best.slice(1)] }
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw new Error('quota') })
    expect(storage.save(passed, storage.prefs).saveWarning).toContain('Progress was not saved')
    expect(records.has(STORE)).toBe(false)
    expect(records.has(SETTINGS)).toBe(true)
    expect(storage.save(passed, storage.prefs).unsaved).toBe(false)
    expect(openStorage().book).toEqual(passed)
  })
})
