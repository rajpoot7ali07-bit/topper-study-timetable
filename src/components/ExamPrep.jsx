import { useMemo, useRef, useState } from 'react'
import { SUBJECTS } from '../data.js'
import { diffDays, formatDateLong, formatDateShort, weekdayOf } from '../utils/academic.js'
import { PHASES, buildExamPlan, dayProgress, doneKey, howToRevise, sortedPapers } from '../utils/exams.js'

/* ---------- shared: one day's checklist ---------- */

export function ExamDayChecklist({ exams, day, onToggle }) {
  return (
    <ul className="exam-items">
      {day.items.map((item, index) => {
        const key = doneKey(day.date, index)
        const checked = Boolean(exams.done[key])
        return (
          <li key={key} className={`exam-item is-${item.kind}${checked ? ' is-done' : ''}`}>
            <label>
              <input type="checkbox" checked={checked} onChange={() => onToggle(key)} />
              <span>{item.text}</span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- Today view card ---------- */

export function ExamTodayCard({ exams, dateKey, onToggle, onOpen }) {
  const plan = useMemo(() => buildExamPlan(exams), [exams])
  const day = plan.find((entry) => entry.date === dateKey)
  const papers = sortedPapers(exams)
  if (!day || !papers.length) return null
  const first = papers[0]
  const daysLeft = diffDays(dateKey, first.date)
  const phase = PHASES[day.phase]
  return (
    <section className="panel exam-today" aria-label="Final exam preparation for today">
      <div className="exam-today__head">
        <div>
          <p className="eyebrow">🎯 {exams.title} · {phase.label}</p>
          <h3>
            {daysLeft > 0
              ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} to the first paper`
              : day.phase === 'exam'
                ? 'Paper day — you are ready'
                : 'Exams are on — focus on the next paper'}
          </h3>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onOpen}>
          Full plan
        </button>
      </div>
      <ExamDayChecklist exams={exams} day={day} onToggle={onToggle} />
    </section>
  )
}

/* ---------- Exams tab ---------- */

const GUIDE = [
  {
    title: 'How to use the days before the exams',
    points: [
      'Follow the three phases: cover the syllabus first, then one full revision round, then mock papers. Don’t start mocks before the syllabus is covered.',
      'Your class and study blocks stay the same — put today’s plan items into those study blocks. Two items per day is enough when done properly.',
      'Every evening tick what you finished. Anything left over goes into tomorrow’s first block, not into the night.',
    ],
  },
  {
    title: 'Study method that works for exams',
    points: [
      'Active recall: close the book and write what you remember, then check. Reading again and again feels productive but sticks less.',
      'Past papers are the best guide: get the last 2–3 years of UOS papers for every subject and mark the questions that repeat.',
      'Make a one-page sheet per subject (formulas, definitions, diagrams). The night before the paper, revise only that sheet.',
      'Your spaced revision (1 → 3 → 7 → 21 days) in the Revise tab keeps running — keep ticking topics there too.',
    ],
  },
  {
    title: 'Subject by subject',
    subjects: true,
  },
  {
    title: 'Sleep, night owl and health',
    points: [
      'During exams, turn night-owl days off (Admin → Timetable): memory sets in during sleep, so an all-nighter before a paper costs marks.',
      'Sleep 7–8 hours, especially the night before a paper. Wake up at least 2 hours before the paper.',
      'Eat proper meals from the Diet tab, drink water, and take a 20-minute walk every day — it lowers tension.',
    ],
  },
  {
    title: 'In the exam hall',
    points: [
      'Read the whole paper in the first 5 minutes and divide your time by marks.',
      'Attempt the questions you know best first. Write headings, draw diagrams, underline key terms.',
      'For numericals, write the formula, then the steps, then the answer with units — steps get marks even if the answer is wrong.',
      'Keep the last 10 minutes to recheck roll number, question numbers and any skipped part.',
    ],
  },
  {
    title: 'When you feel behind or stressed',
    points: [
      'Don’t try to cover everything in one night. Cover the most-repeated past-paper topics first — they carry most of the marks.',
      'If a day is missed, don’t restart the plan; just do today’s items. The plan already reshuffles around your date sheet.',
      'Talk to a friend or family member when the pressure feels heavy — a short break helps more than forcing study.',
    ],
  },
]

function DateSheetEditor({ exams, onChange }) {
  const papers = sortedPapers(exams)
  const names = [...new Set([...SUBJECTS.map((subject) => subject.name), ...papers.map((paper) => paper.subject)])]
  const setPaper = (id, patch) =>
    onChange({ ...exams, estimated: false, papers: exams.papers.map((paper) => (paper.id === id ? { ...paper, ...patch } : paper)) })
  const remove = (id) => onChange({ ...exams, papers: exams.papers.filter((paper) => paper.id !== id) })
  const add = () => {
    const lastDate = papers.length ? papers[papers.length - 1].date : exams.startDate
    const used = new Set(papers.map((paper) => paper.subject))
    const subject = names.find((name) => !used.has(name)) || names[0]
    onChange({
      ...exams,
      papers: [...exams.papers, { id: `paper-${Date.now()}`, subject, date: lastDate, time: '09:00' }],
    })
  }

  return (
    <section className="panel exam-card">
      <div className="exam-card__head">
        <h3>Date sheet</h3>
        <button type="button" className="btn btn-ghost btn-sm" onClick={add}>
          + Add paper
        </button>
      </div>
      {exams.estimated && (
        <p className="exam-note">
          These dates are estimated (from 4 Jan, one paper every two days). When the official date sheet comes, change
          each date here — the whole plan re-arranges itself.
        </p>
      )}
      <div className="exam-sheet">
        {papers.map((paper) => (
          <div key={paper.id} className="exam-sheet__row">
            <select
              aria-label="Subject"
              value={paper.subject}
              onChange={(event) => setPaper(paper.id, { subject: event.target.value })}
            >
              {names.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label={`${paper.subject} date`}
              value={paper.date}
              onChange={(event) => event.target.value && setPaper(paper.id, { date: event.target.value })}
            />
            <input
              type="time"
              aria-label={`${paper.subject} time`}
              value={paper.time}
              onChange={(event) => event.target.value && setPaper(paper.id, { time: event.target.value })}
            />
            <button type="button" className="exam-sheet__del" aria-label={`Remove ${paper.subject}`} onClick={() => remove(paper.id)}>
              ✕
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function ExamPrep({ exams, todayKey, onChange, onToggle }) {
  const plan = useMemo(() => buildExamPlan(exams), [exams])
  const papers = sortedPapers(exams)
  const first = papers[0]
  const last = papers[papers.length - 1]
  const [showPast, setShowPast] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const todayRef = useRef(null)

  const daysLeft = first ? diffDays(todayKey, first.date) : 0
  const prepPlan = plan.filter((day) => day.date < (first?.date || ''))
  const prepDone = prepPlan.length ? prepPlan.reduce((sum, day) => sum + dayProgress(exams, day), 0) / prepPlan.length : 0
  const upcoming = plan.filter((day) => showPast || day.date >= todayKey)
  // a week at a time keeps the phone screen calm; the rest is one tap away
  const visible = showAll ? upcoming : upcoming.slice(0, 7)
  const pastCount = plan.length - plan.filter((day) => day.date >= todayKey).length

  const phaseSpans = ['cover', 'revise', 'mock', 'exam']
    .map((phase) => {
      const days = plan.filter((day) => (phase === 'exam' ? day.phase === 'exam' || day.phase === 'between' : day.phase === phase))
      return days.length ? { phase, from: days[0].date, to: days[days.length - 1].date, count: days.length } : null
    })
    .filter(Boolean)

  return (
    <div className="exam-prep">
      <section className="panel exam-hero">
        <div>
          <p className="eyebrow">🎯 {exams.title}</p>
          <h2>
            {daysLeft > 0 ? (
              <>
                <b>{daysLeft}</b> days to go
              </>
            ) : todayKey <= (last?.date || '') ? (
              'Exams are on'
            ) : (
              'Exams finished'
            )}
          </h2>
          {first && (
            <p className="exam-hero__sub">
              First paper {first.subject} · {formatDateLong(first.date)} · last paper {formatDateShort(last.date)}
            </p>
          )}
        </div>
        <div className="exam-hero__meter" aria-label={`Preparation ${Math.round(prepDone * 100)}% done`}>
          <span style={{ width: `${Math.round(prepDone * 100)}%` }} />
          <small>Prep done {Math.round(prepDone * 100)}%</small>
        </div>
        <ol className="exam-phases">
          {phaseSpans.map((span) => (
            <li key={span.phase} className={`is-${span.phase}`} style={{ flexGrow: span.count }}>
              <b>{span.phase === 'exam' ? 'Exams' : PHASES[span.phase].label}</b>
              <small>
                {formatDateShort(span.from)} – {formatDateShort(span.to)}
              </small>
            </li>
          ))}
        </ol>
      </section>

      <DateSheetEditor exams={exams} onChange={onChange} />

      <section className="panel exam-card">
        <div className="exam-card__head">
          <h3>Day-wise plan</h3>
          {pastCount > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPast((value) => !value)}>
              {showPast ? 'Hide past days' : `Show ${pastCount} past day${pastCount === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
        <div className="exam-days">
          {visible.map((day) => {
            const isToday = day.date === todayKey
            const pct = Math.round(dayProgress(exams, day) * 100)
            const paper = papers.find((entry) => entry.date === day.date)
            return (
              <article
                key={day.date}
                ref={isToday ? todayRef : null}
                className={`exam-day is-${day.phase}${isToday ? ' is-today' : ''}${day.date < todayKey ? ' is-past' : ''}`}
              >
                <header>
                  <div className="exam-day__date">
                    <b>{weekdayOf(day.date)}</b>
                    <span>{formatDateShort(day.date)}</span>
                  </div>
                  <span className={`exam-chip is-${day.phase}`}>
                    {paper ? `Paper · ${paper.subject}` : PHASES[day.phase].short}
                  </span>
                  {isToday && <span className="exam-chip is-today">Today</span>}
                  <span className="exam-day__pct">{pct}%</span>
                </header>
                <ExamDayChecklist exams={exams} day={day} onToggle={onToggle} />
              </article>
            )
          })}
        </div>
        {upcoming.length > 7 && (
          <button type="button" className="btn btn-ghost exam-more" onClick={() => setShowAll((value) => !value)}>
            {showAll ? 'Show only the next 7 days' : `Show all ${upcoming.length} days`}
          </button>
        )}
      </section>

      <section className="panel exam-card exam-guide">
        <h3>Exam preparation guide</h3>
        {GUIDE.map((block) => (
          <details key={block.title} open={block.title.startsWith('How')}>
            <summary>{block.title}</summary>
            {block.subjects ? (
              <ul>
                {[...new Set(papers.map((paper) => paper.subject))].map((subject) => (
                  <li key={subject}>
                    <b>{subject}:</b> {howToRevise(subject)}.
                  </li>
                ))}
              </ul>
            ) : (
              <ul>
                {block.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            )}
          </details>
        ))}
      </section>
    </div>
  )
}
