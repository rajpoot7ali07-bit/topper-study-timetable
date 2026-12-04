import { useEffect, useMemo, useRef, useState } from 'react'
import { searchAll } from '../utils/search.js'

const ORDER = ['Timetable', 'Subject', 'Topic', 'Task', 'Deadline', 'Lab', 'Note']

/** Search the whole saved app from one field, keyboard first. */
export default function GlobalSearch({
  open,
  onClose,
  weekDays,
  tracker,
  labs,
  productivity,
  timeFormat,
  onOpen,
}) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)

  const results = useMemo(
    () =>
      open
        ? searchAll({
            query,
            days: weekDays,
            tracker,
            labs,
            productivity,
            timeFormat,
          })
        : [],
    [open, query, weekDays, tracker, labs, productivity, timeFormat]
  )

  const grouped = useMemo(() => {
    const map = new Map()
    results.forEach((result) => {
      if (!map.has(result.category)) map.set(result.category, [])
      map.get(result.category).push(result)
    })
    return ORDER.filter((category) => map.has(category)).map((category) => [category, map.get(category)])
  }, [results])

  // Keyboard order must match the visual order of the grouped list.
  const flat = useMemo(() => grouped.flatMap(([, items]) => items), [grouped])

  useEffect(() => {
    if (!open) return
    setActive(0)
    const id = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(id)
  }, [open])

  useEffect(() => {
    setActive(0)
  }, [query])

  useEffect(() => {
    if (!open) return undefined
    const handler = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  const choose = (result) => {
    if (!result) return
    onOpen(result.action)
    onClose()
  }

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((prev) => Math.min(flat.length - 1, prev + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((prev) => Math.max(0, prev - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(flat[active])
    }
  }

  let index = -1

  return (
    <div className="search-overlay" role="dialog" aria-modal="true" aria-label="Search the app">
      <button type="button" className="search-overlay__veil" aria-label="Close search" onClick={onClose} />
      <div className="search-panel">
        <div className="search-field">
          <span aria-hidden="true">🔍</span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            placeholder="Search timetable, topics, tasks, deadlines, labs…"
            aria-label="Search timetable, topics, tasks, deadlines and labs"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Esc
          </button>
        </div>

        {query.trim().length < 2 ? (
          <p className="search-empty">
            Type at least two characters. Results open the matching view — nothing is changed by searching.
          </p>
        ) : results.length === 0 ? (
          <p className="search-empty">
            No results for “{query.trim()}”. Try a subject, topic name, task title or date.
          </p>
        ) : (
          <div className="search-results" role="listbox" aria-label="Search results">
            {grouped.map(([category, items]) => (
              <section key={category}>
                <p className="search-category">{category}</p>
                <ul>
                  {items.map((result) => {
                    index += 1
                    const position = index
                    return (
                      <li key={result.id}>
                        <button
                          type="button"
                          className={`search-result${position === active ? ' is-active' : ''}`}
                          role="option"
                          aria-selected={position === active}
                          onMouseEnter={() => setActive(position)}
                          onClick={() => choose(result)}
                        >
                          <span className="search-result__title">{result.title}</span>
                          <span className="search-result__meta">{result.meta}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}

        <p className="search-hint">↑ ↓ to move · Enter to open · Esc to close</p>
      </div>
    </div>
  )
}
