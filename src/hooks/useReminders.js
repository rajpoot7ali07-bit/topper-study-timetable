import { useEffect, useRef } from 'react'
import { WORK_TYPES } from '../utils/planner.js'
import { deadlineDateTime, inQuietHours, planMinutes } from '../utils/productivity.js'
import { notifyFocus } from '../utils/focus.js'

const FIRED_KEY = 'topper.reminders.fired.v1'

function readFired() {
  try {
    const parsed = JSON.parse(localStorage.getItem(FIRED_KEY) || 'null')
    return new Set(Array.isArray(parsed) ? parsed.filter((key) => typeof key === 'string') : [])
  } catch (error) {
    return new Set()
  }
}

function writeFired(set) {
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify([...set].slice(-300)))
  } catch (error) {
    /* reminders are best effort */
  }
}

/**
 * In-app and desktop reminders for study blocks, tasks, deadlines and lab work.
 * Quiet hours silence both; a fired reminder is recorded so it never repeats.
 */
export function useReminders({ productivity, day, dateKey, labs, onNotice }) {
  const firedRef = useRef(readFired())
  const noticeRef = useRef(onNotice)
  noticeRef.current = onNotice

  useEffect(() => {
    const settings = productivity?.settings?.notifications || {}
    if (!settings.enabled) return undefined

    const tick = () => {
      const now = new Date()
      if (inQuietHours(productivity?.settings?.quietHours, now)) return
      const nowMinutes = now.getHours() * 60 + now.getMinutes()
      const nowPlan = nowMinutes < 240 ? nowMinutes + 1440 : nowMinutes
      const lead = Math.max(0, Number(settings.leadMinutes) || 0)
      const reminders = []

      if (settings.study && day) {
        day.slots.forEach((slot, index) => {
          if (!WORK_TYPES.has(slot.type)) return
          const start = Number.isFinite(slot.start) ? slot.start : planMinutes(slot.time)
          if (start === null || start < nowPlan || start > nowPlan + lead) return
          reminders.push({
            key: `study:${dateKey}:${slot.id || index}`,
            title: 'Study session starting',
            body: `${slot.label} · ${slot.time}`,
          })
        })
      }

      if (settings.study) {
        ;(productivity?.tasks || []).forEach((task) => {
          if (task.status === 'done' || task.date !== dateKey) return
          const start = planMinutes(task.start)
          if (start === null || start < nowPlan || start > nowPlan + lead) return
          reminders.push({
            key: `task:${task.id}:${dateKey}`,
            title: 'Task starting soon',
            body: `${task.title} · ${task.start}`,
          })
        })
      }

      if (settings.deadlines) {
        ;(productivity?.deadlines || []).forEach((deadline) => {
          if (deadline.prep === 'ready') return
          const at = deadlineDateTime(deadline)
          if (!at) return
          const diff = at.getTime() - now.getTime()
          if (diff < 0 || diff > lead * 60000) return
          reminders.push({
            key: `deadline:${deadline.id}:${deadline.date}`,
            title: 'Deadline approaching',
            body: `${deadline.title} · ${deadline.time || 'due today'}`,
          })
        })
      }

      if (settings.labs) {
        Object.entries(labs?.labs || {}).forEach(([labId, module]) => {
          ;(module.slots || []).forEach((slot) => {
            if (slot.date !== dateKey || slot.done) return
            const start = planMinutes(slot.start)
            if (start === null || start < nowPlan || start > nowPlan + lead) return
            reminders.push({
              key: `lab:${labId}:${slot.id}`,
              title: 'Lab work starting',
              body: `${slot.title || 'Lab slot'} · ${slot.start}`,
            })
          })
        })
      }

      if (!reminders.length) return
      let changed = false
      reminders.forEach((reminder) => {
        if (firedRef.current.has(reminder.key)) return
        firedRef.current.add(reminder.key)
        changed = true
        const shown = notifyFocus(reminder.title, reminder.body, reminder.key)
        if (!shown) noticeRef.current?.(reminder)
      })
      if (changed) writeFired(firedRef.current)
    }

    tick()
    const id = window.setInterval(tick, 30000)
    return () => window.clearInterval(id)
  }, [productivity, day, dateKey, labs])
}
