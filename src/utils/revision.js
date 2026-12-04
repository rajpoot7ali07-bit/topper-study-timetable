const DAY_MS = 86400000

/** Gaps between revisions: tomorrow, +3d, +7d, then a three-week step. */
export const REVISION_STEPS = [1, 3, 7, 21]

export function revisionDue(topic, now = Date.now()) {
  const revisions = topic?.revisions || []
  if (!revisions.length) {
    return { state: 'new', label: 'Never revised', due: null }
  }

  const last = revisions[revisions.length - 1]
  const step = REVISION_STEPS[Math.min(revisions.length - 1, REVISION_STEPS.length - 1)]
  const due = last + step * DAY_MS
  const diff = due - now

  if (diff <= 0) {
    const overdue = Math.floor(-diff / DAY_MS)
    return {
      state: 'overdue',
      due,
      step,
      label: overdue >= 1 ? `${overdue}d overdue` : 'Due today',
    }
  }

  const days = Math.ceil(diff / DAY_MS)
  return { state: 'ok', due, step, label: days === 1 ? 'Due tomorrow' : `Due in ${days}d` }
}

/**
 * One pick per subject the day asks for: never-revised topics first,
 * then whichever topic has waited longest.
 */
export function pickTopics(tracker, subjects, limit = 3, now = Date.now()) {
  const picks = []

  subjects.forEach((subject) => {
    const topics = tracker?.[subject] || []
    let bestIndex = -1
    let bestRank = Infinity

    topics.forEach((topic, index) => {
      const rank = topic.revisions?.length ? topic.revisions[topic.revisions.length - 1] : -1
      if (rank < bestRank) {
        bestRank = rank
        bestIndex = index
      }
    })

    if (bestIndex >= 0) {
      const topic = topics[bestIndex]
      picks.push({ subject, index: bestIndex, topic, due: revisionDue(topic, now) })
    }
  })

  return picks.slice(0, limit)
}

/** Everything that is due now or has never been revised, most overdue first. */
export function dueTopics(tracker, now = Date.now()) {
  const list = []

  Object.entries(tracker || {}).forEach(([subject, topics]) => {
    ;(topics || []).forEach((topic, index) => {
      const due = revisionDue(topic, now)
      if (due.state !== 'ok') list.push({ subject, index, topic, due })
    })
  })

  return list.sort((a, b) => (a.due.due ?? 0) - (b.due.due ?? 0))
}
