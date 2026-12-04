import { useCallback, useEffect, useRef, useState } from 'react'

const AUTOSAVE_KEY = 'timetable-autosave'

function readAutoSave() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY)
    return raw === null ? true : raw === 'on'
  } catch (error) {
    return true
  }
}

/**
 * One store for data that must outlive the tab: the working copy stays in state
 * (so edits are never lost mid-typing), every change is persisted by the manual
 * save button, and — when auto-save is on — by a debounced write as well.
 */
export function usePersistentStore({ load, save }) {
  const [data, setData] = useState(load)
  const [status, setStatus] = useState('saved')
  const [error, setError] = useState('')
  const [savedAt, setSavedAt] = useState(null)
  const [autoSave, setAutoSaveState] = useState(readAutoSave)

  const dataRef = useRef(data)
  dataRef.current = data
  const savedRef = useRef(JSON.stringify(data))

  /**
   * Writes `next` (or the current draft) immediately and reports whether the
   * device actually stored it. For one-shot saves such as a chosen photo, which
   * must not claim success before the write has happened.
   */
  const writeNow = useCallback(
    (next) => {
      const value = next === undefined ? dataRef.current : next
      if (next !== undefined) setData(next)
      try {
        save(value)
        savedRef.current = JSON.stringify(value)
        setStatus('saved')
        setError('')
        setSavedAt(Date.now())
        return true
      } catch (writeError) {
        setStatus('error')
        setError('Could not save — this browser’s storage is full or blocked. Your changes are still here; free space and try again.')
        return false
      }
    },
    [save]
  )

  /** Saves the current draft, or `next` when a caller hands over a new value. */
  const saveNow = useCallback(
    (next) => {
      const value = next === undefined ? dataRef.current : next
      if (next !== undefined) setData(next)
      setStatus('saving')
      // A short visible "Saving…" state, then the real write result.
      window.setTimeout(() => writeNow(value), 160)
    },
    [writeNow]
  )

  const update = useCallback((updater) => {
    setData((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      if (next && typeof next === 'object') return next
      return prev
    })
  }, [])

  const replace = useCallback((next) => {
    setData(next)
  }, [])

  // Debounced auto-save; invalid/unchanged data never triggers a write.
  useEffect(() => {
    const serialized = JSON.stringify(data)
    if (serialized === savedRef.current) {
      setStatus((prev) => (prev === 'dirty' ? 'saved' : prev))
      return undefined
    }
    setStatus('dirty')
    if (!autoSave) return undefined

    const id = window.setTimeout(() => writeNow(data), 900)
    return () => window.clearTimeout(id)
  }, [data, autoSave, writeNow])

  // Warn before closing with unwritten changes.
  useEffect(() => {
    if (status !== 'dirty' && status !== 'error') return undefined
    const handler = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [status])

  const setAutoSave = useCallback((value) => {
    setAutoSaveState(value)
    try {
      localStorage.setItem(AUTOSAVE_KEY, value ? 'on' : 'off')
    } catch (saveError) {
      /* preference is optional */
    }
  }, [])

  return {
    data,
    update,
    replace,
    status,
    error,
    savedAt,
    saveNow,
    writeNow,
    autoSave,
    setAutoSave,
  }
}
