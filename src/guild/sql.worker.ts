import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { judge } from './judge'
import type { WorkerReply, WorkerRequest } from './types/engine'

const engine = initSqlJs({ locateFile: () => wasmUrl })
self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    const SQL = await engine
    self.postMessage({ seq: data.seq, ...judge(SQL, data) } satisfies WorkerReply)
  } catch {
    self.postMessage({
      seq: data.seq,
      issue: { code: 'TIMEOUT', message: 'Engine failed to load. Refresh to retry. Your draft is safe.' },
    } satisfies WorkerReply)
  }
}
