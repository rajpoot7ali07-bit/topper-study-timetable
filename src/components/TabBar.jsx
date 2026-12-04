import { useEffect, useRef } from 'react'
import { DAYS, LABS } from '../data.js'

const tabs = [
  ...DAYS.map((day) => ({ id: day.key, label: day.key, owl: day.owl })),
  { id: 'exams', label: 'Exams', icon: '🎯' },
  { id: 'planner', label: 'Planner', icon: '🗓' },
  { id: 'productivity', label: 'Tasks', icon: '✅' },
  { id: 'rest', label: 'Rest', icon: '🥗' },
  ...LABS.map((lab) => ({ id: `lab-${lab.id}`, label: lab.short, icon: lab.icon, lab: true })),
  { id: 'tracker', label: 'Tracker' },
  { id: 'guide', label: 'Guide' },
  { id: 'admin', label: 'Admin', icon: '⚙' },
]

export default function TabBar({ tab, onChange, todayKey, completedDays, dates, owlDays = null }) {
  const activeRef = useRef(null)
  const complete = completedDays || new Set()

  useEffect(() => {
    // Keep the active tab visible without moving the page: a smooth vertical
    // scroll here would drag the content under a finger mid-tap.
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
  }, [tab])

  return (
    <nav className="tabs" aria-label="Timetable views">
      <div className="tabs-track">
        {tabs.map((item) => {
          const active = tab === item.id
          const isToday = item.id === todayKey
          const isComplete = complete.has(item.id)
          const dateKey = DAYS.some((day) => day.key === item.id) ? dates?.[item.id] : null
          return (
            <button
              key={item.id}
              ref={active ? activeRef : null}
              type="button"
              className={`tab${active ? ' is-active' : ''}${isToday ? ' has-today' : ''}${
                isComplete ? ' is-complete' : ''
              }${item.lab ? ' tab-lab' : ''}`}
              aria-current={active ? 'page' : undefined}
              aria-label={`${item.label}${dateKey ? `, ${dateKey}` : ''}${isToday ? ', today' : ''}${
                isComplete ? ', daily target complete' : ''
              }`}
              onClick={() => {
                onChange(item.id)
                // Instant, not smooth: the new view starts at the top, and a glide
                // makes a second tap land somewhere else than where it was aimed.
                window.scrollTo({ top: 0, behavior: 'instant' })
              }}
            >
              {item.icon && (
                <span className="tab-icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              {item.label}
              {dateKey && <span className="tab-date">{Number(dateKey.slice(8))}</span>}
              {(owlDays ? owlDays.includes(item.id) : item.owl) && (
                <span className="tab-owl" aria-hidden="true">
                  🦉
                </span>
              )}
              {isComplete ? (
                <span className="tab-check" title="Daily target complete" aria-hidden="true">
                  ✓
                </span>
              ) : (
                isToday && <span className="tab-dot" title="Today" aria-hidden="true" />
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
