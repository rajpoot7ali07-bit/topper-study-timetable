import { useState } from 'react'
import { LABS } from '../data.js'
import { practicalStats } from '../utils/labs.js'
import SaveBar from './SaveBar.jsx'
import LabSyllabus from './LabSyllabus.jsx'
import LabSchedule from './LabSchedule.jsx'

const SECTIONS = [
  { id: 'syllabus', label: 'Syllabus tracker' },
  { id: 'schedule', label: 'Lab scheduler' },
]

/** One dedicated page per lab module: practical syllabus plus its own scheduler. */
export default function LabView({ lab, labs, store, now, onChange }) {
  const [section, setSection] = useState('syllabus')
  const data = labs.labs[lab.id] || { practicals: [], slots: [] }
  const stats = practicalStats(data)

  return (
    <section className={`lab ${lab.tone}`}>
      <div className="day-head">
        <div>
          <p className="eyebrow">Practical lab · separate from the study plan</p>
          <h2 className="day-title">
            <span className="lab-icon" aria-hidden="true">
              {lab.icon}
            </span>
            {lab.name}
          </h2>
        </div>
        <p className="day-total">
          {stats.done}/{stats.total} practicals · {stats.pct}%
        </p>
      </div>

      <SaveBar store={store} label={`${lab.short} changes`} />

      <div className="lab-switch" role="tablist" aria-label={`${lab.name} sections`}>
        {SECTIONS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={section === entry.id}
            className={`lab-switch-button${section === entry.id ? ' is-active' : ''}`}
            onClick={() => setSection(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {section === 'syllabus' ? (
        <LabSyllabus lab={lab} data={data} onChange={onChange} />
      ) : (
        <LabSchedule lab={lab} data={data} labs={labs} onChange={onChange} now={now} />
      )}

      <p className="lab-foot">
        {LABS.length > 1
          ? 'Both labs keep their own practicals, slots and progress — completing one never touches the other.'
          : ''}
      </p>
    </section>
  )
}
