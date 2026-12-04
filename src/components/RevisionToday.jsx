import { useMemo, useState } from 'react'
import { SUBJECTS } from '../data.js'
import { revisionDue } from '../utils/revision.js'
import { detectSubject } from '../utils/stats.js'

/**
 * Today's revision, in three plain steps so it never feels foggy:
 *  1. Capture what each of today's classes taught (one tap, one line).
 *  2. Revise the exact topics that are due — 3 on weekdays, 6 at weekends.
 *  3. See how many you have done today.
 * Spaced repetition (1 → 3 → 7 → 21 days) decides what is due; the day's own
 * revision subjects go first when two topics are equally due.
 */

const DAY_MS = 86400000
const WEEKEND = new Set(['Sat', 'Sun'])

function startOfDay(ms) {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

/** Due topics across every subject: overdue first, then never-revised, oldest first. */
export function revisionQueue(tracker, focusSubjects = [], now = Date.now()) {
  const focus = new Set(focusSubjects)
  const list = []
  Object.entries(tracker || {}).forEach(([subject, topics]) => {
    if (!SUBJECTS.some((entry) => entry.name === subject)) return
    ;(topics || []).forEach((topic, index) => {
      const due = revisionDue(topic, now)
      if (due.state === 'ok') return
      // never-revised topics are due from the moment they are added
      const when = due.state === 'new' ? topic.createdAt || 0 : due.due
      list.push({ subject, index, topic, due, when, focus: focus.has(subject) })
    })
  })
  // Order: missed revisions first, then what was taught today (its first,
  // same-day recall matters most), then older never-revised topics. The day's
  // own revision subjects break ties.
  const today = startOfDay(now)
  const rank = (item) =>
    item.due.state === 'overdue' ? 0 : (item.topic.createdAt || 0) >= today ? 1 : 2
  return list.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (b.focus ? 1 : 0) - (a.focus ? 1 : 0) ||
      (rank(a) === 1 ? b.when - a.when : a.when - b.when)
  )
}

function revisedToday(tracker, now) {
  const from = startOfDay(now)
  let count = 0
  Object.values(tracker || {}).forEach((topics) =>
    (topics || []).forEach((topic) =>
      (topic.revisions || []).forEach((stamp) => {
        if (stamp >= from && stamp < from + DAY_MS) count += 1
      })
    )
  )
  return count
}

function addedToday(tracker, subject, now) {
  const from = startOfDay(now)
  return (tracker?.[subject] || []).filter((topic) => (topic.createdAt || 0) >= from).length
}

export default function RevisionToday({ day, tracker, focusSubjects = [], now = Date.now(), onRevise, onAddTopic, onOpenTracker }) {
  const [openSubject, setOpenSubject] = useState('')
  const [draft, setDraft] = useState('')
  const limit = WEEKEND.has(day.key) ? 6 : 3

  // Today's classes, one entry per subject, for the one-line capture.
  const classes = useMemo(() => {
    const seen = new Map()
    ;(day.slots || []).forEach((slot) => {
      if (slot.type !== 'class') return
      const subject = detectSubject(slot.label)
      if (subject && !seen.has(subject)) seen.set(subject, slot.label)
    })
    return [...seen.entries()].map(([subject, label]) => ({ subject, label }))
  }, [day.slots])

  const queue = useMemo(() => revisionQueue(tracker, focusSubjects, now), [tracker, focusSubjects, now])
  const doneToday = revisedToday(tracker, now)
  const picks = queue.slice(0, limit)
  const goal = Math.max(limit, doneToday)
  const pct = Math.min(100, Math.round((doneToday / goal) * 100))

  const save = (subject) => {
    const name = draft.trim()
    if (!name) return
    onAddTopic(subject, { name })
    setDraft('')
    setOpenSubject('')
  }

  return (
    <section className="panel rev-today" aria-label="Today's revision">
      <header className="rev-today__head">
        <div>
          <p className="picks-kicker">Today’s revision</p>
          <h3>
            {picks.length
              ? `${picks.length} topic${picks.length === 1 ? '' : 's'} · about ${picks.length * 10} min`
              : doneToday
                ? 'All due topics revised'
                : 'Nothing due yet'}
          </h3>
        </div>
        <div className="rev-today__score" aria-label={`${doneToday} revised today`}>
          <b>{doneToday}</b>
          <span>revised today</span>
        </div>
      </header>
      <div className="rev-today__bar" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>

      {classes.length > 0 && (
        <div className="rev-step">
          <p className="rev-step__title">
            <span>1</span> After class: note what was taught
          </p>
          <ul className="rev-capture">
            {classes.map(({ subject, label }) => {
              const added = addedToday(tracker, subject, now)
              return (
                <li key={subject}>
                  {openSubject === subject ? (
                    <form
                      className="rev-capture__form"
                      onSubmit={(event) => {
                        event.preventDefault()
                        save(subject)
                      }}
                    >
                      <label className="sr-only" htmlFor={`rev-${subject}`}>
                        Topic taught in {label}
                      </label>
                      <input
                        id={`rev-${subject}`}
                        value={draft}
                        maxLength={120}
                        placeholder={`Topic from ${subject}, e.g. "Binary trees"`}
                        onChange={(event) => setDraft(event.target.value)}
                        autoFocus
                      />
                      <button type="submit" className="btn btn-primary btn-sm" disabled={!draft.trim()}>
                        Add
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setOpenSubject('')
                          setDraft('')
                        }}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className={`rev-capture__btn${added ? ' is-done' : ''}`}
                      onClick={() => {
                        setOpenSubject(subject)
                        setDraft('')
                      }}
                    >
                      <span>{added ? '✓' : '+'}</span>
                      <b>{subject}</b>
                      <small>{added ? `${added} added today · add another` : 'add today’s topic'}</small>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="rev-step">
        <p className="rev-step__title">
          <span>{classes.length ? 2 : 1}</span> Revise these — recall first, then check your notes
        </p>
        {picks.length ? (
          <ul className="rev-list">
            {picks.map((pick) => (
              <li key={`${pick.subject}-${pick.index}`} className="rev-item">
                <div className="rev-item__text">
                  <span className="pick-subject">{pick.subject}</span>
                  <span className="rev-item__name">{pick.topic.name}</span>
                  <small className={`due due-${pick.due.state}`}>
                    {pick.due.state === 'new' ? 'First revision' : pick.due.label}
                  </small>
                </div>
                <button type="button" className="btn btn-done" onClick={() => onRevise(pick.subject, pick.index)}>
                  Revised ✓
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rev-empty">
            {doneToday
              ? 'Done for today. Tomorrow’s list builds itself from what you add after each class.'
              : 'Nothing is due. Add a topic after each class (step 1) and it comes back here at the right time: tomorrow, then in 3, 7 and 21 days.'}
          </p>
        )}
        {queue.length > picks.length && (
          <p className="rev-more">
            {queue.length - picks.length} more due — they move up as you finish these.{' '}
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenTracker}>
              Open tracker →
            </button>
          </p>
        )}
      </div>
    </section>
  )
}
