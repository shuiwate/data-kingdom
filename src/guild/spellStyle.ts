import type { Word } from './world'

export const spellId = (word: Word) => word.toLowerCase().replaceAll(' ', '-')

// The six primary spells have their own palettes. Modifiers share the SQL keyword ink.
export const spellInk = (word: Word) => 'var(--g-' + spellId(word) + '-light, var(--g-keyword))'
