// Keep the existing tuple format used by the editor, book and saved spell keys.
export type SpellDefinition = readonly [
  keyword: Uppercase<string>,
  name: string,
  subtitle: string,
  description: string,
  example: string,
  tip: string,
  firstMissionIndex: number,
  fallbackColor: `#${string}`,
]

export type MainWord = 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' | 'CREATE' | 'DROP'

export type MissionDefinition<Keyword extends string> = {
  title: string
  story: string
  goal: string
  tip: string
  rule: string
  starter: string
  answer: string
  // The judge checks the first card, even when the tray also offers SELECT for previews.
  cards: [primary: MainWord & Keyword, ...other: Keyword[]]
  ordered?: boolean
}

export type Region = { name: string; guard: string; theme: string; at: number }
export type SchemaColumn = [field: string, type: 'INTEGER' | 'TEXT', description: string]
export type IssueNote = readonly [title: string, advice: string, example: string]
