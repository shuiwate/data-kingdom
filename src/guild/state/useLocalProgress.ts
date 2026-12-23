import { useEffect, useState } from 'react'
import { openStorage } from './storage'

export function useLocalProgress() {
  const [storage] = useState(openStorage)
  const [book, update] = useState(storage.book)
  const [prefs, change] = useState(storage.prefs)
  const [status, setStatus] = useState({ unsaved: false, saveWarning: '' })
  useEffect(() => {
    const result = storage.save(book, prefs)
    queueMicrotask(() => setStatus(previous =>
      previous.saveWarning === result.saveWarning ? previous : result,
    ))
  }, [storage, book, prefs])

  const resetBook = () => update(storage.resetBook())
  const retrySave = () => setStatus(storage.save(book, prefs))
  return { book, update, prefs, change, ...status, resetBook, retrySave }
}
