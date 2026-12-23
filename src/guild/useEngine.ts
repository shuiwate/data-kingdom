import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import SQLWorker from './sql.worker.ts?worker'
import type { Request, Verdict, WorkerReply, WorkerRequest } from './types/engine'

export function useEngine(id: number, input: string, revision: number, composing: boolean) {
  const worker = useRef<Worker | null>(null)
  const serial = useRef(0)
  const timer = useRef(0)
  const pending = useRef(0)
  const running = useRef(false)
  const [attempt, retry] = useState(0)
  const [last, record] = useState<{ key: string; result: Verdict }>()
  const key = JSON.stringify([id, revision, input, attempt])

  const invalidate = useCallback((terminate = false) => {
    serial.current++
    clearTimeout(timer.current)
    clearTimeout(pending.current)
    if (worker.current && (running.current || terminate)) {
      worker.current.terminate()
      worker.current = null
    }
    running.current = false
  }, [])

  const request = useCallback((data: Request, receive: (v: Verdict) => void) => {
    invalidate()
    const seq = serial.current
    const warm = !!worker.current
    const stop = (message: string) => {
      if (serial.current !== seq) return
      invalidate(true)
      receive({ issue: { code: 'TIMEOUT', message } })
    }
    try {
      const instance = (worker.current ??= new SQLWorker())
      running.current = true
      timer.current = window.setTimeout(
        () => stop('Query timed out and stopped. Your draft is safe. Check again.'),
        warm ? 2500 : 10000,
      )
      instance.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.seq !== seq || serial.current !== seq) return
        running.current = false
        invalidate(data.issue?.code === 'TIMEOUT')
        receive(data)
      }
      instance.onerror = () => stop('Engine failed to start. Retry loading. Your draft is safe.')
      instance.postMessage({ ...data, seq } satisfies WorkerRequest)
    } catch {
      stop('Engine failed to start. Retry loading. Your draft is safe.')
    }
  }, [invalidate])

  useLayoutEffect(() => () => invalidate(true), [invalidate])
  useLayoutEffect(() => {
    if (!composing && input.trim()) {
      pending.current = window.setTimeout(
        () => request({ id, input, confirmed: false, mode: 'probe' }, result => record({ key, result })),
        230,
      )
    }
    return () => invalidate()
  }, [id, input, key, request, invalidate, composing])

  function run(mode: Request['mode'] | 'confirm-drop', receive: (v: Verdict) => void) {
    const confirmed = mode === 'confirm-drop'
    request({ id, input, confirmed, mode: mode === 'confirm-drop' ? 'cast' : mode }, receive)
  }
  function reload() {
    invalidate(true)
    retry(n => n + 1)
  }
  return { probe: !composing && last?.key === key ? last.result : undefined, run, reload, invalidate }
}
