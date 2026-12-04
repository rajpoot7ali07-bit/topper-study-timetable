import { parseSlotTime } from './utils/time.js'

export const STORAGE_KEY = 'timetable-tracker-v2'

export const CATEGORIES = [
  { id: 'class', label: 'Class / Practical' },
  { id: 'study', label: 'Study' },
  { id: 'night', label: 'Night owl' },
  { id: 'rest', label: 'Rest' },
  { id: 'sleep', label: 'Sleep' },
]

export const DAYS = [
  {
    key: 'Mon',
    title: 'Monday',
    subtitle: 'Full class day',
    total: 'wake 6:00 AM · sleep 11:00 PM',
    slots: [
      ['6:00–6:20 AM', 'Wake, freshen up', 'rest'],
      ['6:20–7:00 AM', 'Revision (spaced): due topics — Prob & Stats first', 'study'],
      ['7:00–7:40 AM', 'Preview: AI + Info Security topics', 'study'],
      ['7:40–8:00 AM', 'Breakfast, get ready', 'rest'],
      ['8:00–9:30 AM', 'Class: AI', 'class'],
      ['9:30–10:15 AM', 'AI recap: rewrite notes + 3–5 problems', 'study'],
      ['10:15–11:00 AM', 'Rest', 'rest'],
      ['11:00 AM–1:00 PM', 'Class: Info Security', 'class'],
      ['1:00–1:30 PM', 'Lunch', 'rest'],
      ['1:30–1:50 PM', 'Power nap 🛌', 'rest'],
      ['2:00–3:30 PM', 'Practical: Data Structures', 'class'],
      ['3:30–4:00 PM', 'Break: snack, short walk', 'rest'],
      ['4:00–4:45 PM', 'Info Security recap: today’s lecture', 'study'],
      ['4:55–6:15 PM', 'DSA practice: redo today’s practical + new problems', 'study'],
      ['6:15–7:30 PM', 'Rest / Dinner', 'rest'],
      ['7:30–8:45 PM', 'Calculus practice: last lecture’s problems', 'study'],
      ['9:00–10:15 PM', 'Info Security deep practice', 'study'],
      ['10:15–10:30 PM', 'Revision (same day): AI + Info Security — quick recall', 'study'],
      ['10:30–11:00 PM', 'Wind-down: screens off, plan tomorrow', 'rest'],
      ['11:00 PM', 'Sleep 😴 (wake 6:30 AM)', 'sleep'],
    ],
  },
  {
    key: 'Tue',
    title: 'Tuesday',
    subtitle: 'CN + DS day',
    total: 'wake 6:30 AM · sleep 11:00 PM',
    slots: [
      ['6:30–6:50 AM', 'Wake, freshen up', 'rest'],
      ['6:50–7:30 AM', 'Revision (spaced): due topics — AI first', 'study'],
      ['7:30–7:50 AM', 'Breakfast, get ready', 'rest'],
      ['7:50–8:00 AM', 'Skim CN practical steps', 'study'],
      ['8:00–9:30 AM', 'Practical: Computer Networks', 'class'],
      ['9:30–10:15 AM', 'CN recap: rewrite lab steps', 'study'],
      ['10:15–11:00 AM', 'Rest', 'rest'],
      ['11:00 AM–1:00 PM', 'Class: Computer Networks (lecture)', 'class'],
      ['1:00–2:30 PM', 'Practical: Data Structures', 'class'],
      ['2:30–3:10 PM', 'Lunch', 'rest'],
      ['3:10–3:30 PM', 'Power nap 🛌', 'rest'],
      ['3:40–5:10 PM', 'DSA practice: redo today’s practical + new problems', 'study'],
      ['5:10–5:30 PM', 'Break: tea, stretch', 'rest'],
      ['5:30–6:15 PM', 'CN lecture recap: today’s topic', 'study'],
      ['6:15–7:30 PM', 'Rest / Dinner', 'rest'],
      ['7:30–8:45 PM', 'Probability & Stats practice problems', 'study'],
      ['9:00–10:15 PM', 'Info Security practice + lab steps', 'study'],
      ['10:15–10:30 PM', 'Revision (same day): CN + DSA — quick recall', 'study'],
      ['10:30–11:00 PM', 'Wind-down: screens off, plan tomorrow', 'rest'],
      ['11:00 PM', 'Sleep 😴 (wake 6:00 AM)', 'sleep'],
    ],
  },
  {
    key: 'Wed',
    title: 'Wednesday',
    subtitle: 'Night Owl',
    owl: true,
    total: 'wake 6:00 AM · sleep 10:30 PM · owl 2:30 AM',
    slots: [
      ['6:00–6:20 AM', 'Wake, freshen up', 'rest'],
      ['6:20–7:00 AM', 'Revision (spaced): due topics — Calculus first', 'study'],
      ['7:00–7:40 AM', 'Preview: Calculus + Stats topics', 'study'],
      ['7:40–8:00 AM', 'Breakfast, get ready', 'rest'],
      ['8:00–9:30 AM', 'Class: Calculus', 'class'],
      ['9:30–10:15 AM', 'Calculus recap: today’s lecture', 'study'],
      ['10:15–11:00 AM', 'Rest', 'rest'],
      ['11:00 AM–12:30 PM', 'Practical: Computer Networks', 'class'],
      ['12:30–2:00 PM', 'Class: Probability & Stats', 'class'],
      ['2:00–2:40 PM', 'Lunch', 'rest'],
      ['2:40–3:00 PM', 'Power nap 🛌', 'rest'],
      ['3:00–3:30 PM', 'Stats recap: today’s lecture', 'study'],
      ['3:30–5:00 PM', 'Practical: Info Security', 'class'],
      ['5:00–5:45 PM', 'Rest', 'rest'],
      ['5:45–7:00 PM', 'DSA practice: one topic, new problems', 'study'],
      ['7:00–8:00 PM', 'Rest / Dinner (keep it light)', 'rest'],
      ['8:00–8:45 PM', 'CN practical recap: write today’s lab steps', 'study'],
      ['8:45–9:00 PM', 'Revision (same day): Calculus + Stats — quick recall', 'study'],
      ['9:00–9:45 PM', 'Info Security practical recap', 'study'],
      ['9:45–10:30 PM', 'Wind-down: night-owl desk ready, alarm 2:15 AM, screens off', 'rest'],
      ['10:30 PM', 'Sleep 😴 (night owl — wake 2:15 AM)', 'sleep'],
      ['2:15–2:30 AM', 'Wake: water, face wash, lights on', 'rest'],
      ['2:30–3:45 AM', 'Night Block 1: DSA — hardest problems', 'night'],
      ['3:45–4:00 AM', 'Break: stretch, water', 'rest'],
    ],
  },
  {
    key: 'Thu',
    title: 'Thursday',
    subtitle: 'After the night owl',
    total: 'owl until 6:30 AM · recovery sleep 2:15 PM · sleep 10:30 PM',
    slots: [
      ['4:00–5:15 AM', 'Night Block 2: AI — consolidate + past papers', 'night'],
      ['5:15–5:30 AM', 'Break: tea, stretch', 'rest'],
      ['5:30–6:30 AM', 'Night Block 3: Info Security — prepare today’s practical', 'night'],
      ['6:30–7:30 AM', 'Rest, freshen up', 'rest'],
      ['7:30–8:00 AM', 'Breakfast, get ready', 'rest'],
      ['8:00–9:30 AM', 'Class: AI', 'class'],
      ['9:30–11:00 AM', 'Class: Data Structures', 'class'],
      ['11:00–11:45 AM', 'DSA recap: code today’s lecture topic', 'study'],
      ['11:45 AM–12:30 PM', 'Lunch', 'rest'],
      ['12:30–2:00 PM', 'Practical: Info Security', 'class'],
      ['2:15–3:45 PM', 'Recovery nap 🛌 (90 min — one full sleep cycle)', 'rest'],
      ['3:45–4:15 PM', 'Wake, snack, fresh air', 'rest'],
      ['4:15–5:00 PM', 'Info Security recap: today’s practical', 'study'],
      ['5:00–6:00 PM', 'Free / walk', 'rest'],
      ['6:00–7:00 PM', 'Rest / Dinner', 'rest'],
      ['7:00–8:15 PM', 'Revision (spaced): due topics — Prob & Stats first', 'study'],
      ['8:15–9:30 PM', 'AI recap + practice', 'study'],
      ['9:30–10:00 PM', 'Revision (same day): AI + DS + Info Security, then plan Friday', 'study'],
      ['10:00–10:30 PM', 'Wind-down: screens off', 'rest'],
      ['10:30 PM', 'Sleep 😴 (catch-up night — wake 6:15 AM)', 'sleep'],
    ],
  },
  {
    key: 'Fri',
    title: 'Friday',
    subtitle: 'Night Owl',
    owl: true,
    total: 'wake 6:15 AM · sleep 10:30 PM · owl 2:30 AM',
    slots: [
      ['6:15–6:35 AM', 'Wake, freshen up', 'rest'],
      ['6:35–7:00 AM', 'Revision (spaced): due topics — Calculus first', 'study'],
      ['7:00–7:30 AM', 'Preview: Stats + Calculus topics', 'study'],
      ['7:30–8:00 AM', 'Breakfast, get ready', 'rest'],
      ['8:00–9:30 AM', 'Class: Prob & Stats', 'class'],
      ['9:30–11:00 AM', 'Class: Data Structures', 'class'],
      ['11:00–11:45 AM', 'Stats recap: today’s lecture', 'study'],
      ['11:45 AM–12:30 PM', 'Rest', 'rest'],
      ['12:30–2:00 PM', 'Class: Calculus', 'class'],
      ['2:00–2:40 PM', 'Lunch', 'rest'],
      ['2:40–3:00 PM', 'Power nap 🛌', 'rest'],
      ['3:00–3:30 PM', 'Calculus recap: today’s lecture', 'study'],
      ['3:30–4:30 PM', 'Free / rest', 'rest'],
      ['4:30–6:00 PM', 'DSA practice: today’s DS lecture + new problems', 'study'],
      ['6:00–7:00 PM', 'Rest / Dinner (keep it light)', 'rest'],
      ['7:00–8:15 PM', 'CN practice: problems + lab theory', 'study'],
      ['8:15–8:30 PM', 'Revision (same day): Stats + Calculus — quick recall', 'study'],
      ['8:30–9:30 PM', 'Info Security reading: next lecture', 'study'],
      ['9:30–10:30 PM', 'Wind-down: night-owl desk ready, alarm 2:15 AM, screens off', 'rest'],
      ['10:30 PM', 'Sleep 😴 (night owl — wake 2:15 AM)', 'sleep'],
      ['2:15–2:30 AM', 'Wake: water, face wash, lights on', 'rest'],
      ['2:30–3:45 AM', 'Night Block 1: CN — major revision, one older topic', 'night'],
      ['3:45–4:00 AM', 'Break: stretch, water', 'rest'],
    ],
  },
  {
    key: 'Sat',
    title: 'Saturday',
    subtitle: 'After the night owl · major subjects',
    total: 'owl until 7:00 AM · recovery sleep · sleep 10:30 PM',
    slots: [
      ['4:00–5:15 AM', 'Night Block 2: DSA — major revision + coding', 'night'],
      ['5:15–5:30 AM', 'Break: tea, stretch', 'rest'],
      ['5:30–6:45 AM', 'Night Block 3: Info Security — major revision + lab steps', 'night'],
      ['6:45–7:00 AM', 'Shutdown: update tracker, tidy desk', 'night'],
      ['7:00–9:00 AM', 'Recovery sleep 🛌 (2 hours)', 'rest'],
      ['9:00–9:30 AM', 'Breakfast', 'rest'],
      ['9:30–10:45 AM', 'DSA — mock test on this week’s topics', 'study'],
      ['11:00 AM–12:15 PM', 'CN — lab practice: topology + CLI steps', 'study'],
      ['12:15–1:00 PM', 'Lunch', 'rest'],
      ['1:00–1:20 PM', 'Power nap 🛌', 'rest'],
      ['1:30–2:45 PM', 'Info Security — past-paper questions', 'study'],
      ['2:45–4:00 PM', 'Free / outdoor', 'rest'],
      ['4:00–5:15 PM', 'Revision (weekly): weakest minor topic — Stats, Calculus or AI', 'study'],
      ['5:15–5:30 PM', 'Break', 'rest'],
      ['5:30–6:30 PM', 'AI — one older topic + problems', 'study'],
      ['6:30–7:30 PM', 'Rest / Dinner', 'rest'],
      ['7:30–8:30 PM', 'Calculus practice problems', 'study'],
      ['8:30–8:45 PM', 'Revision (same day): today’s major topics', 'study'],
      ['8:45–10:30 PM', 'Free time / family, then wind-down', 'rest'],
      ['10:30 PM', 'Sleep 😴 (~8h — wake 6:30 AM)', 'sleep'],
    ],
  },
  {
    key: 'Sun',
    title: 'Sunday',
    subtitle: 'Past papers + plan the week',
    total: 'wake 6:30 AM · sleep 10:00 PM',
    slots: [
      ['6:30–6:50 AM', 'Wake, freshen up', 'rest'],
      ['6:50–8:20 AM', 'DSA — past-paper questions', 'study'],
      ['8:20–8:50 AM', 'Breakfast', 'rest'],
      ['8:50–10:20 AM', 'CN — past paper / lab revision', 'study'],
      ['10:20–10:40 AM', 'Break', 'rest'],
      ['10:40–11:55 AM', 'Info Security — past paper / lab practice', 'study'],
      ['12:00–1:00 PM', 'Lunch', 'rest'],
      ['1:00–1:20 PM', 'Power nap 🛌', 'rest'],
      ['1:30–2:45 PM', 'Probability & Stats — weekly problem set', 'study'],
      ['2:45–3:15 PM', 'Rest', 'rest'],
      ['3:15–4:30 PM', 'Revision (weekly): all this week’s lecture notes', 'study'],
      ['4:30–6:00 PM', 'Free / outdoor', 'rest'],
      ['6:00–7:00 PM', 'Rest / Dinner', 'rest'],
      ['7:00–8:00 PM', 'Plan next week: update tracker, pick topics, preview Monday', 'study'],
      ['8:00–8:15 PM', 'Revision (same day): quick recall of the week', 'study'],
      ['8:15–10:00 PM', 'Free time / family, then wind-down', 'rest'],
      ['10:00 PM', 'Sleep 😴 (~8h — Monday starts at 6:00 AM)', 'sleep'],
    ],
  },
].map((day) => ({
  ...day,
  slots: day.slots.map(([time, label, type]) => ({ time, label, type })),
}))

/**
 * Subjects are editable from the Admin panel and saved with the planner
 * (settings.subjects). These are the starting list. `keywords` let the app
 * recognise a subject inside a timetable row ("Class: AI", "CN recap"), and
 * `revisionDays` are the weekdays whose revision pick draws from it.
 */
export const DEFAULT_SUBJECTS = [
  { name: 'DSA', level: 'Major', keywords: ['DSA', 'data structures', 'DS'], revisionDays: ['Sat', 'Sun'] },
  { name: 'Computer Networks', level: 'Major', keywords: ['computer networks', 'computer network', 'CN'], revisionDays: ['Sat', 'Sun'] },
  { name: 'Info Security', level: 'Major', keywords: ['info security', 'information security', 'infosec', 'info sec'], revisionDays: ['Sat', 'Sun'] },
  { name: 'AI', level: 'Minor', keywords: ['AI', 'artificial intelligence'], revisionDays: ['Tue'] },
  { name: 'Calculus', level: 'Minor', keywords: ['calculus'], revisionDays: ['Wed', 'Fri'] },
  { name: 'Prob & Stats', level: 'Minor', keywords: ['prob & stats', 'probability', 'statistics', 'stats'], revisionDays: ['Mon', 'Thu'] },
]

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function revisionPlanFor(subjects) {
  const plan = {}
  WEEK.forEach((day) => {
    plan[day] = subjects.filter((subject) => (subject.revisionDays || []).includes(day)).map((subject) => subject.name)
  })
  return plan
}

/*
 * Live bindings: every module that imports SUBJECTS / REVISION_PLAN sees the
 * current list after applySubjects() runs, so one Admin edit reaches the
 * tracker, tasks, search, reports and the day view without extra wiring.
 */
export let SUBJECTS = DEFAULT_SUBJECTS
export let REVISION_PLAN = revisionPlanFor(DEFAULT_SUBJECTS)
let subjectsKey = JSON.stringify(DEFAULT_SUBJECTS)
const subjectListeners = new Set()

export function applySubjects(list) {
  const next = Array.isArray(list) && list.length ? list : DEFAULT_SUBJECTS
  const key = JSON.stringify(next)
  if (key === subjectsKey) return SUBJECTS
  subjectsKey = key
  SUBJECTS = next
  REVISION_PLAN = revisionPlanFor(next)
  subjectListeners.forEach((listener) => listener(next))
  return SUBJECTS
}

export function onSubjectsChange(listener) {
  subjectListeners.add(listener)
  return () => subjectListeners.delete(listener)
}

export const DEFAULT_TOPICS = {
  DSA: [
    'Array ops (insert/delete/update)',
    'Linear + binary search',
    'Merging sorted arrays',
    'Stack operations',
    'Prefix/postfix conversion',
    'Parenthesis matching + evaluation',
    'Hashing',
  ],
}

export function createDefaultTracker() {
  return SUBJECTS.reduce((acc, subject) => {
    acc[subject.name] = (DEFAULT_TOPICS[subject.name] || []).map((name) => ({
      name,
      revisions: [],
      // starter topics are not "added today"
      createdAt: 0,
    }))
    return acc
  }, {})
}

/* ---------- practical lab modules ---------- */

export const LABS = [
  { id: 'cn', name: 'Computer Networks Lab', short: 'CN Lab', icon: '🌐', tone: 'lab-cn' },
  { id: 'sec', name: 'Information Security Lab', short: 'InfoSec Lab', icon: '🛡️', tone: 'lab-sec' },
]

export const LAB_SLOT_TYPES = [
  { id: 'prep', label: 'Practical Preparation', short: 'Prep' },
  { id: 'revision', label: 'Lab Revision', short: 'Revision' },
  { id: 'session', label: 'Lab Session', short: 'Session' },
  { id: 'report', label: 'Lab Report / Assignment', short: 'Report' },
]

export const PREP_STATUSES = [
  { id: 'not-started', label: 'Not started' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'ready', label: 'Ready' },
]

export const REPORT_STATUSES = [
  { id: 'not-started', label: 'Not Started' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
  { id: 'submitted', label: 'Submitted' },
]

/** Offered as a starting point only; every checklist item stays editable. */
export const STARTER_CHECKLIST = [
  'Read the objective',
  'Understand the concept',
  'Prepare the required software',
  'Complete the practical',
  'Verify the output',
  'Prepare the lab report',
]

/* ---------- night-owl window, read from the plan itself ---------- */

// Anything before 6 AM belongs to the tail of the plan day, past midnight.
const asPlanDay = (minutes) => (minutes < 6 * 60 ? minutes + 1440 : minutes)

/**
 * The hero's galaxy is timed by the timetable, not by a second hardcoded
 * schedule: every "night" row across the week is collected, the deep-night
 * stretch opens with the second study block of an owl session (10:15 PM, after
 * setup and block 1) and closes when the last night block ends (2:35 AM).
 * Early night keeps the ordinary moon-and-stars sky.
 */
export const NIGHT_OWL_WINDOW = (() => {
  const blocks = []

  DAYS.forEach((day) => {
    day.slots.forEach((slot) => {
      if (slot.type !== 'night') return
      const range = parseSlotTime(slot.time)
      if (!range) return
      blocks.push({ start: asPlanDay(range.start), end: asPlanDay(range.end) })
    })
  })

  if (!blocks.length) return null
  blocks.sort((a, b) => a.start - b.start)

  // Both owl nights repeat the same rows, so collapse them to distinct starts:
  // setup, block 1, then the deep night from block 2 onwards.
  const starts = [...new Set(blocks.map((block) => block.start))]

  return {
    start: starts[0],
    deep: starts[2] ?? starts[starts.length - 1],
    end: Math.max(...blocks.map((block) => block.end)),
  }
})()
