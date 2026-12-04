import { LABS, SUBJECTS } from '../data.js'
import { formatDateShort } from './academic.js'
import { detectSubject } from './stats.js'
import { deadlineCountdown, formatClock } from './productivity.js'

/**
 * One flat index across the saved app: timetable rows, tracker topics, lab
 * practicals, tasks, deadlines and their notes. Results carry the tab that can
 * open them; nothing is searched that is not actually stored.
 */

const matches = (query, ...values) =>
  values.some((value) => String(value || '').toLowerCase().includes(query))

const CAP = 6

export function searchAll({
  query,
  days = [],
  tracker = {},
  labs = null,
  productivity = null,
  timeFormat = '24',
  now = new Date(),
}) {
  const needle = String(query || '').trim().toLowerCase()
  if (needle.length < 2) return []

  const results = []
  const push = (result) => {
    if (results.filter((entry) => entry.category === result.category).length < CAP) results.push(result)
  }

  days.forEach((day) => {
    const dateKey = day?.dateKey
    if (!dateKey) return
    day.slots.forEach((slot) => {
      if (!matches(needle, slot.label, slot.time, slot.subject, detectSubject(slot.label))) return
      push({
        id: `slot-${dateKey}-${slot.id || slot.label}`,
        category: 'Timetable',
        title: slot.label,
        meta: `${day.title} · ${formatDateShort(dateKey)} · ${slot.time}`,
        action: { type: 'day', tab: day.key },
      })
    })
  })

  SUBJECTS.forEach((subject) => {
    if (!matches(needle, subject.name)) return
    push({
      id: `subject-${subject.name}`,
      category: 'Subject',
      title: subject.name,
      meta: `${subject.level} subject · revision tracker`,
      action: { type: 'tracker' },
    })
  })

  Object.entries(tracker || {}).forEach(([subject, topics]) => {
    ;(topics || []).forEach((topic, index) => {
      if (!matches(needle, topic.name, topic.section, topic.notes)) return
      const noteHit = matches(needle, topic.notes) && !matches(needle, topic.name, topic.section)
      push({
        id: `topic-${subject}-${topic.id || index}`,
        category: noteHit ? 'Note' : 'Topic',
        title: topic.name,
        meta: `${subject}${topic.section ? ` · ${topic.section}` : ''}${
          topic.notes ? ` · ${topic.notes.slice(0, 80)}` : ''
        }`,
        action: { type: 'tracker' },
      })
    })
  })

  LABS.forEach((lab) => {
    const module = labs?.labs?.[lab.id]
    ;(module?.practicals || []).forEach((practical) => {
      if (!matches(needle, practical.title, practical.topics, practical.objective, practical.notes)) return
      push({
        id: `practical-${lab.id}-${practical.id}`,
        category: 'Lab',
        title: practical.title || `Practical ${practical.number}`,
        meta: `${lab.short} · Practical ${practical.number}${practical.topics ? ` · ${practical.topics}` : ''}`,
        action: { type: 'lab', labId: lab.id },
      })
    })
    ;(module?.slots || []).forEach((slot) => {
      if (!matches(needle, slot.title, slot.type)) return
      push({
        id: `labslot-${lab.id}-${slot.id}`,
        category: 'Lab',
        title: slot.title || 'Lab slot',
        meta: `${lab.short} · ${slot.date} ${slot.start || ''}${slot.end ? `–${slot.end}` : ''}`,
        action: { type: 'lab', labId: lab.id },
      })
    })
  })

  ;(productivity?.tasks || []).forEach((task) => {
    if (!matches(needle, task.title, task.subject, task.notes)) return
    const noteHit = matches(needle, task.notes) && !matches(needle, task.title, task.subject)
    push({
      id: `task-${task.id}`,
      category: noteHit ? 'Note' : 'Task',
      title: task.title,
      meta: `${task.date || 'No date'}${task.start ? ` · ${formatClock(task.start, timeFormat)}` : ''} · ${
        task.status === 'done' ? 'Done' : `${task.priority} priority`
      }`,
      action: { type: 'productivity', view: 'tasks' },
    })
  })

  ;(productivity?.deadlines || []).forEach((deadline) => {
    if (!matches(needle, deadline.title, deadline.subject, deadline.notes, deadline.kind)) return
    const countdown = deadlineCountdown(deadline, now)
    push({
      id: `deadline-${deadline.id}`,
      category: 'Deadline',
      title: deadline.title,
      meta: `${deadline.subject ? `${deadline.subject} · ` : ''}${deadline.date}${
        deadline.time ? ` ${formatClock(deadline.time, timeFormat)}` : ''
      }${countdown ? ` · ${countdown.label}` : ''}`,
      action: { type: 'productivity', view: 'deadlines' },
    })
  })

  return results
}
