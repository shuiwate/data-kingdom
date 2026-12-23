import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'
import type { Sound } from './sound'
import { missions, type Issue, type Word } from './world'

// v1 的学习记录与偏好分别持久化。关卡索引和提示索引都从 0 开始。
export type Draft = { input: string; fails: number; hints: number[] }
type IssueCounts = Partial<Record<Issue, number>>
type SpellStats = { casts: number; passes: number; errors: IssueCounts }
export type RecordBook = {
  started: boolean
  best: number[]
  drafts: Record<number, Draft>
  last: Word
  stats: Partial<Record<Word, SpellStats>>
  errors: IssueCounts
  solo: boolean
  current: number
}
export const defaults = {
  sound: true,
  soundChosen: false,
  quiet: false,
  simple: false,
  ambient: true,
  ui: true,
  spell: true,
  volume: 60,
  particles: true,
  scenery: true,
  quality: 'auto',
}
export type Prefs = typeof defaults
export const fresh = (): RecordBook => ({
  started: false,
  best: missions.map(() => 0),
  drafts: {},
  last: 'SELECT',
  stats: {},
  errors: {},
  solo: false,
  current: 0,
})
export const startDraft = (id: number): Draft => ({ input: missions[id].starter, hints: [], fails: 0 })
export const STORE = 'data-kingdom.v1'
export const SETTINGS = STORE + '.preferences'

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
export const next = (book: RecordBook) => {
  const first = book.best.indexOf(0)
  return first < 0 ? missions.length - 1 : first
}
export const rank = (stars: number) => ({
  xp: stars * 20,
  level: Math.floor(stars / 5) + 1,
  title: [
    'Guild Novice',
    'Star Apprentice',
    'Dawn Caster',
    'Mistwalker',
    'Beacon Keeper',
    'Tower Scholar',
    'Star Mage',
    'Guardian of the Realm',
  ][Math.floor(stars / 5)],
})
export const mastery = (b: RecordBook, word: Word) => {
  const s = b.stats[word]
  return !s?.casts ? 'Unseen' : s.passes >= 3 ? 'Mastered' : s.passes ? 'Learned' : 'Discovered'
}
export const Context = createContext<{
  book: RecordBook
  update: Dispatch<SetStateAction<RecordBook>>
  quiet: boolean
  unsaved: boolean
  retrySave: () => void
  cue: Sound
  lite: boolean
  particles: boolean
  protect: (reason: string) => void
  reset: () => void
} | null>(null)
export function useGuild() {
  return useContext(Context)!
}
