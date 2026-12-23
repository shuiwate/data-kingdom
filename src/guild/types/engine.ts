import type { QueryExecResult } from 'sql.js'
import type { Problem } from '../compiler'

export type Request = {
  id: number
  input: string
  mode: 'probe' | 'try' | 'cast' | 'backup'
  confirmed: boolean
}

export type Evidence = {
  affected?: number
  total?: number
  evidence?: string
}

// A probe, blocked action or backup never counts as a failed answer.
type Unscored = { pass?: never; wanted?: never }
type NoResult = Unscored & { result?: never; time?: never }
type Executed = {
  issue?: never
  snapshot?: never
  result: QueryExecResult
  time: number
} & (Unscored | { pass: true; wanted?: never } | { pass: false; wanted: QueryExecResult })

export type Verdict = Evidence & (
  | (NoResult & { issue?: Problem; snapshot?: never })
  | (NoResult & { issue?: never; snapshot: Uint8Array; total: number })
  | Executed
)

export type WorkerRequest = Request & { seq: number }
export type WorkerReply = Verdict & { seq: number }
