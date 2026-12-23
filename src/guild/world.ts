import type { IssueNote, MissionDefinition, Region, SchemaColumn, SpellDefinition } from './types/content'

export const regions: Region[] = [
  { name: 'Dawnvale', guard: 'Milo the Star Owl', theme: 'Restore the villagers’ names to the guild roster.', at: 0 },
  { name: 'Mistwood', guard: 'Syl the Lantern Stag', theme: 'Follow the crystals to find the star trail through the woods.', at: 4 },
  { name: 'Starspire', guard: 'Auri the Star Dragon', theme: 'Repair the tower lights and trace the corruption to its source.', at: 7 },
  { name: 'The Void', guard: 'Ash, Knight of the Broken Ring', theme: 'Seal the old log and close the last rift.', at: 11 },
]

export const spells = [
  [
    'CREATE',
    'Forge',
    'Give Form',
    'Create a table with named, typed columns.',
    'TABLE beacons (id INTEGER PRIMARY KEY, name TEXT)',
    'Check the table name and separate column definitions with commas.',
    7,
    '#ffce72',
  ],
  [
    'INSERT',
    'Summon',
    'Through the Gate',
    'Add new rows to a table.',
    'INTO crystals (id, owner, power) VALUES (9, 2, 8)',
    'List the columns so each value has a destination.',
    8,
    '#76e5b1',
  ],
  [
    'SELECT',
    'Reveal',
    'Sight Beyond Sight',
    'Choose which columns or expressions to return.',
    'name FROM villagers',
    'An asterisk returns every column. List just the columns you need, in order.',
    0,
    '#78caff',
  ],
  [
    'UPDATE',
    'Transmute',
    'Rewrite the Runes',
    'Use SET to change values in selected rows.',
    'crystals SET power = 9 WHERE id = 1',
    'Without WHERE, every row changes. Preview the rows with SELECT first.',
    9,
    '#ffab58',
  ],
  [
    'DELETE',
    'Purify',
    'A Clean Slate',
    'Remove matching rows and keep the table.',
    'FROM crystals WHERE id = 4',
    'Check which rows WHERE selects. Use DROP only to remove the table itself.',
    10,
    '#e6f2ff',
  ],
  [
    'DROP',
    'Unbind',
    'Break the Ring',
    'Remove a table and all its rows.',
    'TABLE old_log',
    'Only in the Void. Back up the database, verify the row count and confirm the table name.',
    11,
    '#d6adff',
  ],
  ['FROM', 'Trace', 'Find the Source', 'Name the source table.', 'villagers', 'Write SELECT before FROM.', 0, '#82dcdd'],
  [
    'JOIN',
    'Link',
    'Twin Stars',
    'Connect related rows from two tables.',
    'crystals ON villagers.id = crystals.owner',
    'Use the table name to distinguish columns with the same name.',
    4,
    '#a3c5ff',
  ],
  [
    'ON',
    'Pact',
    'Seal the Pact',
    'Define how rows from two tables match.',
    'villagers.id = crystals.owner',
    'Match the keys from both tables. Comparing a column to itself will not link them.',
    4,
    '#a3c5ff',
  ],
  [
    'WHERE',
    'Ward',
    'Draw the Boundary',
    'Filter individual rows before grouping.',
    'rank >= 3',
    'Put text in single quotes. Test for missing values with IS NULL.',
    1,
    '#89e2b4',
  ],
  [
    'GROUP BY',
    'Gather',
    'Gather the Stars',
    'Group rows that share a value.',
    'owner',
    'Select the grouping columns and aggregate values.',
    5,
    '#ffc486',
  ],
  [
    'HAVING',
    'Judge',
    'Judgment of the Stars',
    'Filter groups after aggregation.',
    'SUM(power) >= 10',
    'Use HAVING to filter group totals. WHERE runs before those totals exist.',
    6,
    '#ffc486',
  ],
  [
    'ORDER BY',
    'Order',
    'Align the Stars',
    'Sort by one or more expressions.',
    'rank DESC',
    'The default is ascending. Use DESC for descending order.',
    2,
    '#abbeff',
  ],
  ['LIMIT', 'Focus', 'Hold the Moment', 'Limit the number of rows returned.', '2', 'Set the ranking with ORDER BY before taking the top rows.', 2, '#d6adff'],
  ['VALUES', 'Infuse', 'A Star Takes Its Place', 'Supply values for INSERT.', '(9, 2, 8)', 'Match the order of the column list.', 8, '#76e5b1'],
  ['SET', 'Inscribe', 'In Fresh Ink', 'Specify new values for UPDATE.', 'power = 9', 'Separate assignments with commas.', 9, '#ffab58'],
  [
    'WITH',
    'Imprint',
    'A Fleeting Mark',
    'Name a query for use within one statement.',
    'v AS (SELECT name FROM villagers)',
    'Follow the common table expression with the main query.',
    6,
    '#a3c5ff',
  ],
  [
    'DISTINCT',
    'Clarify',
    'Dispel Echoes',
    'Keep only distinct result rows.',
    'role',
    'Place it after SELECT. It checks all selected columns together.',
    3,
    '#e8d69f',
  ],
  ['AS', 'Name', 'A New Name', 'Give an expression or table an alias.', 'total', 'Place AS after the expression you want to name.', 5, '#e8d69f'],
] as const satisfies readonly SpellDefinition[]

export type Word = (typeof spells)[number][0]
// Display order only. The lesson sequence and spell keys are persisted independently.
export const catalog = [spells[2], spells[1], spells[3], spells[4], spells[0], spells[5], ...spells.slice(6)]
export const mainSpells = spells.slice(0, 6)
export const catalogMain = catalog.slice(0, 6)
export const spell = (key: string) => spells.find((s) => s[0] === key) ?? spells[2]
// v1 drafts may still contain the original spell names. Keep user input and quoted SQL intact.
const legacyNames = new Map<string, Word>(Object.entries({
  '创造咒': 'CREATE',
  '召唤咒': 'INSERT',
  '探测咒': 'SELECT',
  '改造咒': 'UPDATE',
  '净化咒': 'DELETE',
  '消解咒': 'DROP',
  '溯源咒': 'FROM',
  '联结咒': 'JOIN',
  '契印': 'ON',
  '结界咒': 'WHERE',
  '归环咒': 'GROUP BY',
  '裁决咒': 'HAVING',
  '律令咒': 'ORDER BY',
  '收束咒': 'LIMIT',
  '降灵咒': 'VALUES',
  '改写咒': 'SET',
  '刻印咒': 'WITH',
  '澄明符': 'DISTINCT',
  '赋名符': 'AS',
} as const))
export const spellWord = (name: string) =>
  spells.find(s => s[1].toLowerCase() === name.toLowerCase())?.[0] ?? legacyNames.get(name)

export const arcs: Word[] = ['SELECT', 'FROM', 'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT']
export const logic: Word[] = [
  'FROM',
  'JOIN',
  'WHERE',
  'GROUP BY',
  'HAVING',
  'SELECT',
  'DISTINCT',
  'ORDER BY',
  'LIMIT',
]
export const risk = (key: string) =>
  key === 'DROP'
    ? 'Sealed'
    : ['UPDATE', 'DELETE'].includes(key)
      ? 'Restricted'
      : ['SELECT', 'INSERT'].includes(key)
        ? 'Caution'
        : 'Standard'

export const schema = {
  villagers: [
    ['id', 'INTEGER', 'Primary key'],
    ['name', 'TEXT', 'Name'],
    ['role', 'TEXT', 'Role'],
    ['rank', 'INTEGER', 'Rank'],
  ],
  crystals: [
    ['id', 'INTEGER', 'Primary key'],
    ['owner', 'INTEGER', 'Foreign key → villagers.id'],
    ['power', 'INTEGER', 'Power'],
  ],
  old_log: [
    ['id', 'INTEGER', 'Primary key'],
    ['note', 'TEXT', 'Old log'],
  ],
} satisfies Record<string, SchemaColumn[]>
export const seed = `
PRAGMA foreign_keys=ON;
CREATE TABLE villagers(id INTEGER PRIMARY KEY, name TEXT, role TEXT, rank INTEGER);
INSERT INTO villagers VALUES (1,'Erin','Apothecary',2),(2,'Lynn','Knight',5),(3,'Luna','Scholar',4),(4,'Wren','Apothecary',1),(5,'Noah','Knight',3);
CREATE TABLE crystals(id INTEGER PRIMARY KEY, owner INTEGER REFERENCES villagers(id), power INTEGER);
INSERT INTO crystals VALUES (1,1,4),(2,2,8),(3,1,6),(4,3,0),(5,2,5),(6,4,3);
CREATE TABLE old_log(id INTEGER PRIMARY KEY,note TEXT);
INSERT INTO old_log VALUES (1,'Star gate opened'),(2,'Corruption spread'),(3,'Starlight restored');`

export type Mission = MissionDefinition<Word>
export const missions: Mission[] = [
  {
    title: 'The Lost Roster',
    story: 'Every name has vanished from the guild roster.',
    goal: 'Find everyone in villagers. Return only the name column.',
    starter: '【Reveal】*\n【Trace】villagers',
    answer: 'SELECT name\nFROM villagers',
    cards: ['SELECT', 'FROM'],
    tip: 'An asterisk selects every column. Replace * with name on the first line. Keep the table on the second.',
    rule: 'SELECT chooses the columns to display. FROM names the source table.',
  },
  {
    title: 'The Night Watch',
    story: 'Dusk is falling. The village needs a night watch.',
    goal: 'Find villagers with a rank of at least 3. Return name, then rank.',
    starter: '【Reveal】name, rank\n【Trace】villagers',
    answer: 'SELECT name, rank\nFROM villagers\nWHERE rank >= 3',
    cards: ['SELECT', 'FROM', 'WHERE'],
    tip: 'Add a filter after the table name. “At least” includes equality. Use >=.',
    rule: 'WHERE keeps only the rows for which the condition is true.',
  },
  {
    title: 'Twin Beacons',
    story: 'Two beacons await the strongest watchkeepers.',
    goal: 'Sort villagers by rank, highest first. Return name and rank for the top two.',
    starter: '【Reveal】name, rank\n【Trace】villagers',
    answer: 'SELECT name, rank\nFROM villagers\nORDER BY rank DESC\nLIMIT 2',
    ordered: true,
    cards: ['SELECT', 'FROM', 'WHERE', 'ORDER BY', 'LIMIT'],
    tip: 'Sort by rank in descending order, then limit the number of rows.',
    rule: 'ORDER BY … DESC sorts from highest to lowest. LIMIT keeps the first rows.',
  },
  {
    title: 'Gate of Echoes',
    story: 'Each role can light its rune on the gate only once.',
    goal: 'List each distinct role in villagers once, in ascending order. Return only role.',
    starter: '【Reveal】role\n【Trace】villagers',
    answer: 'SELECT DISTINCT role\nFROM villagers\nORDER BY role',
    ordered: true,
    cards: ['SELECT', 'DISTINCT', 'FROM', 'ORDER BY'],
    tip: 'Place DISTINCT between SELECT and role, then set the sort order.',
    rule: 'DISTINCT removes duplicate result rows. ORDER BY defaults to ascending order.',
  },
  {
    title: 'Lost Crystals',
    story: 'The mist has erased the names of the crystal keepers.',
    goal: 'Match villagers.id to crystals.owner. Return the owner’s name and each crystal’s power in ascending crystals.id order.',
    starter: '【Reveal】name, power\n【Trace】villagers',
    answer:
      'SELECT name, power\nFROM villagers\nJOIN crystals ON villagers.id = crystals.owner\nORDER BY crystals.id',
    ordered: true,
    cards: ['SELECT', 'FROM', 'JOIN', 'ON', 'ORDER BY'],
    tip: 'Name the second table after JOIN. Use ON to match the keys from both tables.',
    rule: 'JOIN … ON pairs rows by key. Qualify shared column names with the table name.',
  },
  {
    title: 'Gathering Light',
    story: 'Syl needs to measure each keeper’s power.',
    goal: 'Group crystals by owner. Return owner and the sum of power, naming the sum total.',
    starter: '【Reveal】owner, SUM(power)\n【Trace】crystals',
    answer: 'SELECT owner, SUM(power) AS total\nFROM crystals\nGROUP BY owner',
    cards: ['SELECT', 'AS', 'FROM', 'GROUP BY'],
    tip: 'Alias SUM(power) as total and group by owner.',
    rule: 'GROUP BY collects rows with matching keys. SUM adds the values in each group.',
  },
  {
    title: 'Lantern’s Verdict',
    story: 'Only the brightest lanterns can guide us out.',
    goal: 'Sum power by owner in crystals. Keep totals of at least 10. Return owner and total, highest total first.',
    starter: '【Reveal】owner, SUM(power) AS total\n【Trace】crystals\n【Gather】owner',
    answer:
      'SELECT owner, SUM(power) AS total\nFROM crystals\nGROUP BY owner\nHAVING SUM(power) >= 10\nORDER BY total DESC',
    ordered: true,
    cards: ['SELECT', 'FROM', 'GROUP BY', 'HAVING', 'ORDER BY', 'AS', 'WITH'],
    tip: 'Use HAVING to filter group totals, then sort the results.',
    rule: 'WHERE filters rows. HAVING filters groups after aggregation.',
  },
  {
    title: 'A New Beacon',
    story: 'The tower’s beacon register is blank.',
    goal: 'Create an empty beacons table. Define id as INTEGER PRIMARY KEY, then name as TEXT. Add no other constraints.',
    starter: '【Forge】TABLE beacons ( )',
    answer: 'CREATE TABLE beacons (id INTEGER PRIMARY KEY, name TEXT)',
    cards: ['CREATE'],
    tip: 'List each column and type inside parentheses. Add PRIMARY KEY after the type for id.',
    rule: 'CREATE TABLE defines the structure. A PRIMARY KEY identifies each row.',
  },
  {
    title: 'Seventh Crystal',
    story: 'A fully charged crystal has arrived at the city gate.',
    goal: 'Add one row to crystals with id 7, owner 2 and power 8. Keep every existing row.',
    starter: '【Summon】INTO crystals (id, owner, power)',
    answer: 'INSERT INTO crystals (id, owner, power)\nVALUES (7, 2, 8)',
    cards: ['INSERT', 'VALUES'],
    tip: 'After VALUES, put the three numbers in parentheses in column order.',
    rule: 'Each value in VALUES matches the column in the same position after INSERT INTO.',
  },
  {
    title: 'The Star Core',
    story: 'Corruption has altered the first crystal’s reading.',
    goal: 'In crystals, change power to 9 only for id 1. Leave everything else unchanged.',
    starter: '【Transmute】crystals\n【Inscribe】power = 9',
    answer: 'UPDATE crystals\nSET power = 9\nWHERE id = 1',
    cards: ['UPDATE', 'SET', 'WHERE', 'SELECT', 'FROM'],
    tip: 'Use WHERE with the unique id and verify that only one row will change.',
    rule: 'In UPDATE, SET supplies the new values and WHERE selects the rows to change.',
  },
  {
    title: 'Fading Echoes',
    story: 'Spent crystals keep echoing a distorted signal.',
    goal: 'Delete rows with zero power from crystals. Keep the other crystals and the table structure.',
    starter: '【Purify】FROM crystals',
    answer: 'DELETE FROM crystals\nWHERE power = 0',
    cards: ['DELETE', 'WHERE', 'SELECT', 'FROM'],
    tip: 'Filter for zero power with WHERE. Check which rows will be removed first.',
    rule: 'DELETE FROM removes matching rows. The table remains.',
  },
  {
    title: 'The Last Rift',
    story: 'The old log keeps replaying the blight. Save a copy before you break the loop.',
    goal: 'Back up the trial database. Verify the row count and name of old_log. Drop only that table.',
    starter: '【Unbind】TABLE ',
    answer: 'DROP TABLE old_log',
    cards: ['DROP', 'SELECT', 'FROM'],
    tip: 'Write the exact table name after TABLE and complete the safety checks.',
    rule: 'DROP TABLE removes the structure and all rows. Verify the target and keep a restorable backup.',
  },
]
export const regionOf = (id: number) => (id >= 11 ? 3 : id >= 7 ? 2 : id >= 4 ? 1 : 0)
export const isBoss = (id: number) => regionOf(id + 1) !== regionOf(id) || id === missions.length - 1
export const num = (n: number) => String(n + 1).padStart(2, '0')
export const gate = (id: number) => '/guild/trial/' + (id + 1)
export const mapAt = (id: number) => '/guild/map/' + (id + 1)
export const notes = {
  ORDER: ['Tangled Runes', 'Write the clauses in this order.', 'SELECT name FROM villagers WHERE rank >= 3'],
  TABLE: ['Lost Source', 'Check the table name after FROM.', 'SELECT name FROM villagers'],
  COLUMN: ['Unknown Inscription', 'Match column names to the schema.', 'SELECT name, rank FROM villagers'],
  AMBIGUOUS: [
    'Ambiguous Column',
    'Add the table name when two tables share a column name.',
    'SELECT villagers.id FROM villagers JOIN crystals ON villagers.id = crystals.owner',
  ],
  SYNTAX: ['Broken Spell', 'Check for missing names, commas, parentheses or quotes.', 'SELECT name, role FROM villagers'],
  RANGE: [
    'Unstable Ward',
    'Use a selective WHERE clause to limit updates or deletions.',
    'UPDATE crystals SET power = 9 WHERE id = 1',
  ],
  SEAL: ['Sealed Ring', 'Only the designated old table can be dropped in the Void.', 'Back up first, then verify the row count and table name.'],
  TIMEOUT: ['Mana Overload', 'Simplify the query and return fewer rows.', 'SELECT name FROM villagers LIMIT 5'],
  DIFF: ['Spell Mismatch', 'Check column names, row counts, filter boundaries and sort order against the target.', 'ORDER BY rank DESC LIMIT 2'],
  SCOPE: ['Out of Bounds', 'Run one query or the single write allowed in this trial.', 'SELECT name FROM villagers'],
} as const satisfies Record<string, IssueNote>
export type Issue = keyof typeof notes
