import { SUBJECTS } from '../data.js'
import { dateKeyOf, shiftDateKey } from './planDay.js'
import { diffDays, isDateKey, weekdayOf } from './academic.js'

/*
 * Final-exam preparation: a date sheet the user edits, and a day-by-day plan
 * generated from it. The plan is recomputed from the date sheet every time, so
 * changing a paper's date re-plans every day around it; only the ticks are
 * stored.
 */

const KEY = 'timetable-exams-v1'
export const FIRST_PAPER_DEFAULT = '2027-01-04'

/** Estimated sheet: one paper every two days (no Sundays), majors first. */
function defaultPapers() {
  const ordered = [...SUBJECTS].sort((a, b) => (a.level === b.level ? 0 : a.level === 'Major' ? -1 : 1))
  let date = FIRST_PAPER_DEFAULT
  return ordered.map((subject, index) => {
    if (index > 0) {
      date = shiftDateKey(date, 2)
      if (weekdayOf(date) === 'Sun') date = shiftDateKey(date, 1)
    }
    return { id: `paper-${index + 1}`, subject: subject.name, date, time: '09:00' }
  })
}

export function createDefaultExams(todayKey = dateKeyOf(new Date())) {
  return {
    version: 1,
    title: 'Final exams',
    startDate: todayKey < FIRST_PAPER_DEFAULT ? todayKey : FIRST_PAPER_DEFAULT,
    estimated: true,
    papers: defaultPapers(),
    done: {},
  }
}

export function normalizeExams(raw) {
  const fallback = createDefaultExams()
  if (!raw || typeof raw !== 'object') return fallback
  const papers = (Array.isArray(raw.papers) ? raw.papers : [])
    .filter((paper) => paper && typeof paper.subject === 'string' && isDateKey(paper.date))
    .map((paper, index) => ({
      id: typeof paper.id === 'string' ? paper.id : `paper-${Date.now()}-${index}`,
      subject: paper.subject.slice(0, 60),
      date: paper.date,
      time: /^\d{2}:\d{2}$/.test(paper.time || '') ? paper.time : '09:00',
    }))
  const done = {}
  if (raw.done && typeof raw.done === 'object') {
    Object.entries(raw.done).forEach(([key, value]) => {
      if (value === true && typeof key === 'string') done[key] = true
    })
  }
  return {
    version: 1,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.slice(0, 60) : 'Final exams',
    startDate: isDateKey(raw.startDate) ? raw.startDate : fallback.startDate,
    estimated: raw.estimated !== false,
    papers: papers.length ? papers : fallback.papers,
    done,
  }
}

export function loadExams() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? normalizeExams(JSON.parse(raw)) : createDefaultExams()
  } catch (error) {
    return createDefaultExams()
  }
}

export function saveExams(exams) {
  localStorage.setItem(KEY, JSON.stringify(exams))
}

export function sortedPapers(exams) {
  return [...(exams?.papers || [])].sort((a, b) => (a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date)))
}

function levelOf(name) {
  return SUBJECTS.find((subject) => subject.name === name)?.level || 'Minor'
}

/** Majors appear twice as often as minors in the cover-and-practise rotation. */
function weightedRotation(names) {
  const majors = names.filter((name) => levelOf(name) === 'Major')
  const minors = names.filter((name) => levelOf(name) !== 'Major')
  const out = []
  const rounds = Math.max(majors.length, 1)
  let m = 0
  for (let round = 0; round < Math.max(rounds, minors.length); round += 1) {
    majors.forEach((name) => out.push(name))
    if (minors.length) {
      out.push(minors[m % minors.length])
      m += 1
    }
  }
  return out.length ? out : names
}

/* What each subject's revision actually looks like, so a plan line is a task,
   not just a subject name. */
const HOW = {
  DSA: 'dry-run every algorithm on paper, trace arrays/stacks/queues by hand, write code from memory',
  'Computer Networks': 'OSI/TCP-IP layers, subnetting numericals, protocol diagrams (TCP handshake, DNS, ARP)',
  'Info Security': 'CIA triad, attacks vs controls, crypto (symmetric/asymmetric/hash), definitions with examples',
  AI: 'search algorithms (BFS, DFS, UCS, A*) traced on a graph, agents, heuristics, short definitions',
  Calculus: 'solve worked examples without looking, formula sheet, limits/derivatives/integration drills',
  'Prob & Stats': 'formula sheet, solve numericals (mean, variance, Bayes, distributions), check units of every answer',
}
export function howToRevise(subject) {
  return HOW[subject] || 'key definitions, diagrams and the most-asked past-paper questions'
}

/**
 * The plan: every date from the plan start to the last paper, each with a
 * phase and two or three concrete items.
 */
export function buildExamPlan(exams) {
  const papers = sortedPapers(exams)
  if (!papers.length) return []
  const subjects = [...new Set(papers.map((paper) => paper.subject))]
  const first = papers[0].date
  const last = papers[papers.length - 1].date
  const start = exams.startDate < first ? exams.startDate : first
  const prepDays = Math.max(0, diffDays(start, first))

  // Phase lengths: the last 5 days are mocks, about a third before that is a
  // full revision round, the rest covers the syllabus.
  const mockDays = Math.min(5, prepDays)
  const reviseDays = Math.min(Math.max(subjects.length, Math.round((prepDays - mockDays) * 0.35)), prepDays - mockDays)
  const coverDays = prepDays - mockDays - reviseDays

  const rotation = weightedRotation(subjects)
  const examOrder = papers.map((paper) => paper.subject)
  const plan = []

  for (let offset = 0; ; offset += 1) {
    const date = shiftDateKey(start, offset)
    if (date > last) break
    const items = []
    let phase
    const paperToday = papers.filter((paper) => paper.date === date)
    const nextPaper = papers.find((paper) => paper.date > date)

    if (paperToday.length) {
      phase = 'exam'
      paperToday.forEach((paper) => {
        items.push({ kind: 'exam', subject: paper.subject, text: `Paper: ${paper.subject} at ${paper.time}. Reach early, read the whole paper first, attempt the questions you know best first.` })
      })
      if (nextPaper) {
        items.push({ kind: 'light', subject: nextPaper.subject, text: `After the paper: rest 1–2 hours, then a light pass of ${nextPaper.subject} (formula sheet and headings only).` })
      } else {
        items.push({ kind: 'rest', text: 'Last paper — well done. Rest properly tonight.' })
      }
    } else if (date >= first) {
      phase = 'between'
      const days = nextPaper ? diffDays(date, nextPaper.date) : 0
      if (nextPaper && days <= 1) {
        items.push({ kind: 'revise', subject: nextPaper.subject, text: `Final revision: ${nextPaper.subject} — ${howToRevise(nextPaper.subject)}.` })
        items.push({ kind: 'paper', subject: nextPaper.subject, text: `One past paper of ${nextPaper.subject}, timed. Mark the questions you got wrong and revise only those.` })
        items.push({ kind: 'rest', text: 'Sleep by 11 PM. No all-nighter before a paper.' })
      } else if (nextPaper) {
        items.push({ kind: 'cover', subject: nextPaper.subject, text: `Deep revision: ${nextPaper.subject} — go chapter by chapter through your notes.` })
        items.push({ kind: 'paper', subject: nextPaper.subject, text: `Past paper of ${nextPaper.subject} (last 2 years) — solve, then check.` })
      }
    } else if (offset < coverDays) {
      phase = 'cover'
      const a = rotation[(offset * 2) % rotation.length]
      let b = rotation[(offset * 2 + 1) % rotation.length]
      if (b === a) b = rotation[(offset * 2 + 2) % rotation.length]
      items.push({ kind: 'cover', subject: a, text: `Cover: ${a} — finish one pending chapter and write 1-page notes for it.` })
      items.push({ kind: 'practice', subject: b, text: `Practise: ${b} — 10 questions from exercises or past papers.` })
      items.push({ kind: 'recall', text: '15 min: recall yesterday’s topics without notes, then check.' })
    } else if (offset < coverDays + reviseDays) {
      phase = 'revise'
      const index = offset - coverDays
      const subject = examOrder[index % examOrder.length]
      const other = examOrder[(index + 1) % examOrder.length]
      items.push({ kind: 'revise', subject, text: `Full revision: ${subject} — ${howToRevise(subject)}.` })
      if (other !== subject) items.push({ kind: 'paper', subject: other, text: `Past paper: ${other} — attempt it, mark weak topics.` })
      items.push({ kind: 'recall', text: 'Update your one-page formula/definition sheet for today’s subject.' })
    } else {
      phase = 'mock'
      const index = offset - coverDays - reviseDays
      const lastPrepDay = date === shiftDateKey(first, -1)
      if (lastPrepDay) {
        items.push({ kind: 'revise', subject: examOrder[0], text: `Light revision only: ${examOrder[0]} — read your 1-page sheet twice.` })
        items.push({ kind: 'rest', text: 'Pack: roll number slip, ID card, 2 pens, calculator, pencil, scale. Sleep by 10:30 PM.' })
      } else {
        const subject = examOrder[index % examOrder.length]
        items.push({ kind: 'paper', subject, text: `Mock paper: ${subject} — full paper in exam time, no notes.` })
        items.push({ kind: 'revise', subject, text: `Fix the mistakes from the mock: revise only the questions you got wrong in ${subject}.` })
      }
    }
    plan.push({ date, phase, items })
  }
  return plan
}

export const PHASES = {
  cover: { label: 'Cover syllabus', short: 'Cover' },
  revise: { label: 'Revision round', short: 'Revise' },
  mock: { label: 'Mock papers', short: 'Mocks' },
  exam: { label: 'Paper day', short: 'Paper' },
  between: { label: 'Between papers', short: 'Next paper' },
}

export function doneKey(date, index) {
  return `${date}#${index}`
}

export function dayProgress(exams, day) {
  if (!day?.items?.length) return 0
  const done = day.items.filter((_, index) => exams.done[doneKey(day.date, index)]).length
  return done / day.items.length
}
