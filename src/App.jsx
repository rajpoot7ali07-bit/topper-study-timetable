import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LABS, applySubjects, createDefaultTracker } from './data.js'
import { getPlanDay, shiftDateKey, weekDates } from './utils/planDay.js'
import { DAY_KEYS, semesterWeeks, weekNumberFor, weekStartKey, weekdayOf } from './utils/academic.js'
import { formatClock } from './utils/time.js'
import { appNow } from './utils/clock.js'
import {
  completedWeekDays,
  entryOf,
  loadProgress,
  saveProgress,
  streakStats,
  toggleSlot,
} from './utils/progress.js'
import { clearFocusSession, loadFocusSession } from './utils/focus.js'
import { useAmbient } from './hooks/useAmbient.js'
import { useSkyWeather } from './hooks/useSkyWeather.js'
import { usePersistentStore } from './hooks/usePersistentStore.js'
import { useNow } from './hooks/useNow.js'
import { setPreviewTheme } from './hooks/useThemePreview.js'
import {
  emptyTopic,
  loadTracker,
  mergeTrackers,
  normalizeTracker,
  saveTracker,
} from './utils/topics.js'
import { loadLabs, saveLabs } from './utils/labs.js'
import { loadProductivity, saveProductivity } from './utils/productivity.js'
import { useReminders } from './hooks/useReminders.js'
import { useServiceWorkerUpdate } from './hooks/useServiceWorkerUpdate.js'
import {
  clockMinutes,
  dayWakeSleep,
  freezeDates,
  loadPlanner,
  nightOwlWindow,
  resolveDay,
  savePlanner,
} from './utils/planner.js'
import TabBar from './components/TabBar.jsx'
import DayView from './components/DayView.jsx'
import Tracker from './components/Tracker.jsx'
import Guide from './components/Guide.jsx'
import Sky from './components/Sky.jsx'
import PrintWeek from './components/PrintWeek.jsx'
import WeatherChip from './components/WeatherChip.jsx'
import AdminPanel from './components/AdminPanel.jsx'
import CyberTerminal from './components/CyberTerminal.jsx'
import ExamPrep, { ExamTodayCard } from './components/ExamPrep.jsx'
import { loadExams, saveExams } from './utils/exams.js'
import { CyberScene, CodingScene, CodingPanel, MathsScene, MathsPanel, NetworkScene, NetworkPanel, AiScene, AiPanel } from './components/HeroScenes.jsx'
import { buildCoachLines } from './utils/coach.js'
import { loadCoords, solarGeometry } from './utils/sky.js'
import HeroStatus from './components/HeroStatus.jsx'
import FocusMode from './components/FocusMode.jsx'
import LabView from './components/LabView.jsx'
import WeekBar from './components/WeekBar.jsx'
import PlannerView from './components/PlannerView.jsx'
import RestView from './components/RestView.jsx'
import ThemeGallery from './components/ThemeGallery.jsx'
import ProductivityView from './components/ProductivityView.jsx'
import GlobalSearch from './components/GlobalSearch.jsx'
import { resolveTheme, themeById } from './utils/themes.js'

// A focus session survives a refresh: reopen it if it was touched recently.
function initialFocusBlock() {
  const saved = loadFocusSession()
  if (!saved) return null
  if (Date.now() - (saved.savedAt || 0) > 12 * 60 * 60 * 1000) {
    clearFocusSession()
    return null
  }
  return saved.block
}

const scrollTop = () => window.scrollTo({ top: 0, behavior: 'instant' })

export default function App() {
  const [planDay, setPlanDay] = useState(() => getPlanDay(appNow()))
  const [weekStart, setWeekStart] = useState(() => weekStartKey(getPlanDay(appNow()).dateKey))
  const [tab, setTab] = useState(() => getPlanDay(appNow()).key)
  const [progress, setProgress] = useState(loadProgress)
  const [ambient, setAmbient] = useAmbient()
  const [focus, setFocus] = useState(initialFocusBlock)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [deskView, setDeskView] = useState('today')
  const [searchOpen, setSearchOpen] = useState(false)
  const [reminder, setReminder] = useState(null)
  const [focusVersion, setFocusVersion] = useState(0)
  const now = useNow(30000)
  const updateNotice = useServiceWorkerUpdate()
  // Dismissing hides this one notice only; the next activated worker shows again.
  const [dismissedNotice, setDismissedNotice] = useState(0)

  const trackerStore = usePersistentStore({ load: loadTracker, save: saveTracker })
  const labStore = usePersistentStore({ load: loadLabs, save: saveLabs })
  const plannerStore = usePersistentStore({ load: loadPlanner, save: savePlanner })
  const productivityStore = usePersistentStore({ load: loadProductivity, save: saveProductivity })
  // Final-exam plan: the date sheet and the ticks, written straight away.
  const [exams, setExams] = useState(loadExams)
  useEffect(() => {
    try {
      saveExams(exams)
    } catch (error) {
      /* storage full: the plan still works for this session */
    }
  }, [exams])
  const toggleExamItem = (key) =>
    setExams((current) => {
      const done = { ...current.done }
      if (done[key]) delete done[key]
      else done[key] = true
      return { ...current, done }
    })
  const tracker = trackerStore.data
  const labs = labStore.data
  const planner = plannerStore.data
  const productivity = productivityStore.data
  // The subject list is edited in Admin; every module reads it through data.js.
  applySubjects(planner.settings.subjects)
  const calmMode = planner.settings.calmMode === true

  // Theme: fixed, or Auto (light while the sun is up, dark after sunset),
  // using the same sun maths as the live sky. `now` ticks every 30 s.
  const themeSetting = planner.settings.theme
  const activeThemeId = useMemo(() => {
    if (!themeSetting || themeSetting.mode !== 'auto') return themeSetting?.fixed || 'midnight'
    const date = now instanceof Date ? now : new Date()
    let daytime
    try {
      const geo = solarGeometry(date, loadCoords())
      const minutes = date.getHours() * 60 + date.getMinutes()
      daytime = minutes >= geo.sunrise && minutes < geo.sunset
    } catch (error) {
      daytime = date.getHours() >= 6 && date.getHours() < 18
    }
    return daytime ? themeSetting.day : themeSetting.night
  }, [themeSetting, now])

  const sceneTheme = ['cyber', 'coding', 'maths', 'network', 'ai'].includes(activeThemeId) ? activeThemeId : null

  useEffect(() => {
    document.documentElement.dataset.theme = activeThemeId
    const meta = document.querySelector('meta[name="theme-color"]')
    const colors = { midnight: '#0a0d16', cyber: '#05080b', coding: '#0b1020', maths: '#16302a', network: '#071a24', ai: '#0a1324', journal: '#f5efe4' }
    if (meta) meta.setAttribute('content', colors[activeThemeId] || '#0a0d16')
  }, [activeThemeId])

  const dates = useMemo(() => weekDates(weekStart), [weekStart])
  const weekDays = useMemo(
    () => DAY_KEYS.map((key) => resolveDay(planner, dates[key])).filter(Boolean),
    [planner, dates]
  )
  const dayDateKey = dates[tab] || null
  const day = useMemo(
    () => (dayDateKey ? resolveDay(planner, dayDateKey) : null),
    [planner, dayDateKey]
  )
  const nextDay = useMemo(
    () => (dayDateKey ? resolveDay(planner, shiftDateKey(dayDateKey, 1)) : null),
    [planner, dayDateKey]
  )

  const dayForDate = useCallback((dateKey) => resolveDay(planner, dateKey), [planner])

  // The AI theme's robot coach reads today's real plan, revision and exam data.
  const coachLines = useMemo(() => {
    if (activeThemeId !== 'ai') return []
    const today = resolveDay(planner, planDay.dateKey)
    return buildCoachLines({
      now,
      slots: today?.slots || [],
      tracker,
      tasks: productivity.tasks,
      exams,
      todayKey: planDay.dateKey,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeThemeId, planner, planDay.dateKey, tracker, productivity.tasks, exams, Math.floor(now.getTime() / 300000)])

  // Reminders respect quiet hours, the notification switches and browser permission.
  useReminders({ productivity, day, dateKey: planDay.dateKey, labs, onNotice: setReminder })

  useEffect(() => {
    if (!reminder) return undefined
    const id = window.setTimeout(() => setReminder(null), 9000)
    return () => window.clearTimeout(id)
  }, [reminder])

  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // A saved default view is applied once, never on top of later navigation.
  const defaultViewApplied = useRef(false)
  useEffect(() => {
    if (defaultViewApplied.current) return
    defaultViewApplied.current = true
    if (productivity.settings.defaultView === 'planner') setTab('planner')
    if (productivity.settings.defaultView === 'productivity') setTab('productivity')
  }, [productivity.settings.defaultView])

  const toggleTask = useCallback(
    (id) => {
      productivityStore.update((prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) =>
          task.id === id
            ? {
                ...task,
                status: task.status === 'done' ? 'open' : 'done',
                completedAt: task.status === 'done' ? null : Date.now(),
              }
            : task
        ),
      }))
    },
    [productivityStore]
  )
  const streak = useMemo(
    () => streakStats(progress, planDay.dateKey, dayForDate),
    [progress, planDay.dateKey, dayForDate]
  )
  const completedDays = useMemo(
    () => completedWeekDays(progress, planDay.dateKey, dayForDate),
    [progress, planDay.dateKey, dayForDate]
  )
  // The night-owl galaxy window (from the plan's night blocks) applies on the
  // night-owl days themselves; every night also gets the galaxy from 12 AM
  // until dawn (see getSky).
  const owlTonight = (planner.settings.nightOwlDays || []).includes(planDay.key)
  const galaxyWindow = useMemo(
    () => (owlTonight ? nightOwlWindow(planner) : null),
    [planner, owlTonight]
  )
  const skySettings = planner.settings.sky
  const activeTheme = useMemo(() => resolveTheme(skySettings), [skySettings])
  const defaultTheme = themeById(skySettings.defaultThemeId)
  const skyWeather = useSkyWeather(skySettings)

  useEffect(() => {
    saveProgress(progress)
  }, [progress])

  // Past days are frozen before any schedule edit can reach them, so completed
  // history keeps the rows it actually had.
  const plannerUpdate = plannerStore.update
  useEffect(() => {
    const todayKey = planDay.dateKey
    const past = Object.keys(progress).filter(
      (key) => /^\d{4}-\d{2}-\d{2}$/.test(key) && key < todayKey
    )
    if (!past.length) return
    plannerUpdate((prev) => freezeDates(prev, past, todayKey))
  }, [progress, planDay.dateKey, plannerUpdate])

  // Past dates that already carry progress are frozen again immediately before
  // any schedule edit, so "entire schedule" can never rewrite a finished day.
  const guardedPlannerUpdate = useCallback(
    (updater) => {
      const past = Object.keys(progress).filter(
        (key) => /^\d{4}-\d{2}-\d{2}$/.test(key) && key < planDay.dateKey
      )
      plannerUpdate((prev) => {
        const frozen = past.length ? freezeDates(prev, past, planDay.dateKey) : prev
        return updater(frozen)
      })
    },
    [progress, planDay.dateKey, plannerUpdate]
  )

  const plannerStoreView = useMemo(
    () => ({ ...plannerStore, update: guardedPlannerUpdate }),
    [plannerStore, guardedPlannerUpdate]
  )

  /**
   * Admin → Subjects. A renamed subject carries its tracker topics, timetable
   * links, tasks and deadlines with it, so nothing is orphaned by a new name.
   */
  const saveSubjects = useCallback(
    (subjects, renames = []) => {
      const renameMap = new Map(renames.map((entry) => [entry.from, entry.to]))
      const renamed = (value) => (renameMap.has(value) ? renameMap.get(value) : value)
      guardedPlannerUpdate((prev) => ({
        ...prev,
        settings: { ...prev.settings, subjects },
        activities: renameMap.size
          ? prev.activities.map((activity) => ({ ...activity, subject: renamed(activity.subject) }))
          : prev.activities,
      }))
      if (!renameMap.size) return
      trackerStore.update((prev) => {
        const next = {}
        Object.entries(prev).forEach(([subject, topics]) => {
          const target = renamed(subject)
          next[target] = [...(next[target] || []), ...topics]
        })
        return next
      })
      productivityStore.update((prev) => ({
        ...prev,
        tasks: (prev.tasks || []).map((task) => ({ ...task, subject: renamed(task.subject) })),
        deadlines: (prev.deadlines || []).map((deadline) => ({ ...deadline, subject: renamed(deadline.subject) })),
      }))
    },
    [guardedPlannerUpdate, trackerStore, productivityStore]
  )

  /* ---------- weather & atmosphere themes ---------- */

  const updateSky = useCallback(
    (patch) => {
      plannerStore.update((prev) => {
        const sky = prev.settings.sky || {}
        const next = typeof patch === 'function' ? patch(sky) : patch
        return { ...prev, settings: { ...prev.settings, sky: { ...sky, ...next } } }
      })
    },
    [plannerStore]
  )

  const applyTheme = useCallback(
    (id) => {
      setPreviewTheme(null)
      setGalleryOpen(false)
      updateSky({ themeMode: id ? 'manual' : 'auto', themeId: id || 'auto' })
    },
    [updateSky]
  )

  const closeGallery = useCallback(() => {
    setPreviewTheme(null)
    setGalleryOpen(false)
  }, [])

  const toggleFavourite = useCallback(
    (id) => {
      updateSky((sky) => {
        const list = Array.isArray(sky.favourites) ? sky.favourites : []
        return {
          favourites: list.includes(id) ? list.filter((item) => item !== id) : [...list, id],
        }
      })
    },
    [updateSky]
  )

  const makeDefaultTheme = useCallback(
    (id) => {
      setPreviewTheme(null)
      setGalleryOpen(false)
      updateSky({ defaultThemeId: id, themeMode: 'manual', themeId: id })
    },
    [updateSky]
  )

  // Keeps "today" honest when the app stays open past 4 AM.
  useEffect(() => {
    const id = setInterval(() => {
      setPlanDay((prev) => {
        const next = getPlanDay(appNow())
        return prev.key === next.key && prev.dateKey === next.dateKey ? prev : next
      })
    }, 30000)
    return () => clearInterval(id)
  }, [])

  // Follow the new day into the new week, unless the user is browsing another week.
  const previousToday = useRef(planDay.dateKey)
  useEffect(() => {
    const previous = previousToday.current
    if (previous === planDay.dateKey) return
    setWeekStart((current) =>
      current === weekStartKey(previous) ? weekStartKey(planDay.dateKey) : current
    )
    previousToday.current = planDay.dateKey
  }, [planDay.dateKey])

  const activeLab = LABS.find((lab) => `lab-${lab.id}` === tab)

  const goWeek = useCallback((delta) => {
    setWeekStart((prev) => shiftDateKey(prev, delta * 7))
    scrollTop()
  }, [])

  const handleWeekChange = useCallback((startKey) => {
    setWeekStart(weekStartKey(startKey))
    scrollTop()
  }, [])

  const goThisWeek = useCallback(() => {
    const today = getPlanDay(appNow())
    setWeekStart(weekStartKey(today.dateKey))
    setTab(today.key)
    scrollTop()
  }, [])

  const openPlannerDate = useCallback((dateKey) => {
    setWeekStart(weekStartKey(dateKey))
    setTab(weekdayOf(dateKey))
    scrollTop()
  }, [])

  const jumpToWeek = useCallback((dateKey) => {
    setWeekStart(weekStartKey(dateKey))
    scrollTop()
  }, [])

  /* ---------- revision tracker ---------- */

  const addTopic = useCallback(
    (subject, fields) => {
      trackerStore.update((prev) => ({
        ...prev,
        [subject]: [...(prev[subject] || []), emptyTopic(fields)],
      }))
    },
    [trackerStore]
  )

  const revise = useCallback(
    (subject, index) => {
      trackerStore.update((prev) => ({
        ...prev,
        [subject]: (prev[subject] || []).map((topic, i) =>
          i === index
            ? {
                ...topic,
                status: 'done',
                revisions: [...(topic.revisions || []), Date.now()],
              }
            : topic
        ),
      }))
    },
    [trackerStore]
  )

  const updateTopic = useCallback(
    (subject, index, patch) => {
      trackerStore.update((prev) => ({
        ...prev,
        [subject]: (prev[subject] || []).map((topic, i) =>
          i === index ? { ...topic, ...patch, revisions: topic.revisions || [] } : topic
        ),
      }))
    },
    [trackerStore]
  )

  const removeTopic = useCallback(
    (subject, index) => {
      if (!window.confirm('Delete this topic?')) return
      trackerStore.update((prev) => ({
        ...prev,
        [subject]: (prev[subject] || []).filter((_, i) => i !== index),
      }))
    },
    [trackerStore]
  )

  const resetTracker = useCallback(() => {
    if (!window.confirm('Reset the whole tracker? Export a backup first if you need it.')) return
    trackerStore.saveNow(normalizeTracker(createDefaultTracker()))
  }, [trackerStore])

  const importTracker = useCallback(
    (parsed, mode) => {
      if (mode === 'replace') {
        trackerStore.saveNow(parsed.tracker)
        if (parsed.labs) labStore.saveNow(parsed.labs)
        return
      }
      trackerStore.update((prev) => mergeTrackers(prev, parsed.tracker))
    },
    [trackerStore, labStore]
  )

  /* ---------- lab modules ---------- */

  const updateLab = useCallback(
    (labId, updater) => {
      labStore.update((prev) => {
        const current = prev.labs?.[labId] || { practicals: [], slots: [] }
        const next = updater(current) || current
        return { ...prev, labs: { ...prev.labs, [labId]: next } }
      })
    },
    [labStore]
  )

  // Completing a lab session ticks its practical too; the reverse is never done.
  const completeLabSlot = useCallback(
    (labId, slotId) => {
      updateLab(labId, (lab) => {
        const slot = lab.slots.find((entry) => entry.id === slotId)
        if (!slot) return lab
        return {
          ...lab,
          slots: lab.slots.map((entry) => (entry.id === slotId ? { ...entry, done: true } : entry)),
          practicals:
            slot.type === 'session' && slot.practicalId
              ? lab.practicals.map((practical) =>
                  practical.id === slot.practicalId ? { ...practical, done: true } : practical
                )
              : lab.practicals,
        }
      })
    },
    [updateLab]
  )

  const markSlot = useCallback((dateKey, dayKey, index, status) => {
    setProgress((prev) => toggleSlot(prev, dateKey, dayKey, index, status))
  }, [])

  // Focus Mode only completes a block; it never toggles a done block back off.
  const markSlotDone = useCallback((dateKey, dayKey, index) => {
    setProgress((prev) =>
      entryOf(prev, dateKey).done.includes(index)
        ? prev
        : toggleSlot(prev, dateKey, dayKey, index, 'done')
    )
  }, [])

  const openSearchResult = useCallback((action) => {
    if (action.type === 'day') setTab(action.tab)
    else if (action.type === 'tracker') setTab('tracker')
    else if (action.type === 'lab') setTab(`lab-${action.labId}`)
    else if (action.type === 'productivity') {
      setDeskView(action.view || 'today')
      setTab('productivity')
    }
    scrollTop()
  }, [])

  const openFocus = useCallback((block) => setFocus(block), [])
  const closeFocus = useCallback(() => {
    clearFocusSession()
    setFocus(null)
    // Dashboard focus totals read the saved history, so refresh them now.
    setFocusVersion((value) => value + 1)
  }, [])

  const focusDone = focus ? entryOf(progress, focus.dateKey).done.includes(focus.index) : false

  const todayWeek = weekNumberFor(planDay.dateKey, planner.semester)
  const selectedWeek = weekNumberFor(weekStart, planner.semester)
  const totalWeeks = semesterWeeks(planner.semester)
  const isCurrentWeek = weekStart === weekStartKey(planDay.dateKey)
  const todayTabKey = dates[planDay.key] === planDay.dateKey ? planDay.key : null
  // The chip follows the day being viewed, read from that day's own rows;
  // Settings → Routine only fills in when a day has no wake or sleep row.
  const viewedTimes = dayWakeSleep(day)
  const wakeClock = formatClock(viewedTimes.wake ?? clockMinutes(planner.settings.wakeTime) ?? 350)
  const sleepClock = formatClock(viewedTimes.sleep ?? clockMinutes(planner.settings.sleepTime) ?? 1380)

  return (
    <>
      <div className="atmosphere" aria-hidden="true" />
      <div className="shell">
        <header className="hero">
          {/* Cyber, Coding and Maths run their own header scene; the other themes
              show the live weather sky. */}
          {sceneTheme === 'cyber' && <CyberScene motion={ambient && !calmMode} />}
          {sceneTheme === 'coding' && <CodingScene motion={ambient && !calmMode} />}
          {sceneTheme === 'maths' && <MathsScene motion={ambient && !calmMode} />}
          {sceneTheme === 'network' && <NetworkScene motion={ambient && !calmMode} />}
          {sceneTheme === 'ai' && <AiScene motion={ambient && !calmMode} />}
          {!sceneTheme && (
            <Sky
              ambient={ambient && !calmMode}
              nightWindow={galaxyWindow}
              settings={skySettings}
              conditions={skyWeather.conditions}
              coords={skyWeather.coords}
              theme={activeTheme}
            />
          )}
          {sceneTheme === 'cyber' && <CyberTerminal motion={ambient && !calmMode} />}
          {sceneTheme === 'coding' && <CodingPanel motion={ambient && !calmMode} />}
          {sceneTheme === 'maths' && <MathsPanel motion={ambient && !calmMode} />}
          {sceneTheme === 'network' && <NetworkPanel motion={ambient && !calmMode} />}
          {sceneTheme === 'ai' && <AiPanel motion={ambient && !calmMode} lines={coachLines} />}
          <div className="brand">
            <span className="brand-mark">🦉</span>
            <div>
              <p className="eyebrow">Study plan · recurring weekly</p>
              <h1>
                Topper Study <span>Timetable</span>
              </h1>
            </div>
          </div>
          <HeroStatus />
          <p className="hero-sub">
            Lectures covered daily · minor revision on weekdays · major revision on weekends
          </p>
          <div className="chips">
            <span className="chip chip-owl">
              Night owl: {planner.settings.nightOwlDays.join(' + ') || 'none set'}
            </span>
            <span className="chip">
              {planner.semester.name} · Week {todayWeek} of {totalWeeks}
            </span>
            <span className="chip">
              {day ? `${day.key} · ` : ''}
              {viewedTimes.owlMorning ? 'Night owl morning' : `Wake ${wakeClock}`} · Sleep {sleepClock}
            </span>
            {!calmMode && !sceneTheme && (
            <WeatherChip
              status={skyWeather.status}
              conditions={skyWeather.conditions}
              fetchedAt={skyWeather.fetchedAt}
              location={skyWeather.location}
            />
            )}
            <button
              type="button"
              className="chip chip-search"
              aria-haspopup="dialog"
              onClick={() => setSearchOpen(true)}
              title="Search timetable, tasks, deadlines and labs (Ctrl+K)"
            >
              🔍 Search <kbd>Ctrl K</kbd>
            </button>
            {!calmMode && !sceneTheme && (
            <button
              type="button"
              className={`chip chip-theme${activeTheme ? ' is-manual' : ''}`}
              aria-haspopup="dialog"
              onClick={() => setGalleryOpen(true)}
              title="Open Weather & Atmosphere Themes"
            >
              Weather &amp; Atmosphere Themes
              {activeTheme ? ` · ${activeTheme.name}` : ' · Live weather'}
            </button>
            )}
            {!sceneTheme && defaultTheme && activeTheme?.id !== defaultTheme.id && (
              <button
                type="button"
                className="chip chip-theme-reset"
                onClick={() => applyTheme(defaultTheme.id)}
                title={`Restore your saved default theme: ${defaultTheme.name}`}
              >
                ↺ {defaultTheme.name}
              </button>
            )}
            <button
              type="button"
              className="chip chip-toggle"
              aria-pressed={ambient}
              onClick={() => setAmbient(!ambient)}
            >
              {ambient ? 'Ambient motion on' : 'Ambient motion off'}
            </button>
          </div>
        </header>

        <WeekBar
          weekStart={weekStart}
          weekNumber={selectedWeek}
          totalWeeks={totalWeeks}
          semesterName={planner.semester.name}
          isCurrent={isCurrentWeek}
          onPrev={() => goWeek(-1)}
          onNext={() => goWeek(1)}
          onToday={goThisWeek}
          onPlanner={() => setTab('planner')}
          onJump={jumpToWeek}
        />

        <TabBar
          tab={tab}
          onChange={setTab}
          todayKey={todayTabKey}
          completedDays={completedDays}
          dates={dates}
          owlDays={planner.settings.nightOwlDays}
        />

        <main className="content" key={tab}>
          {day && (
            <DayView
              day={day}
              nextDay={nextDay}
              isToday={dayDateKey === planDay.dateKey}
              isYesterday={false}
              dateKey={dayDateKey}
              tracker={tracker}
              progress={progress}
              labs={labs}
              planner={planner}
              isPast={dayDateKey < planDay.dateKey}
              onRevise={revise}
              onAddTopic={addTopic}
              onMark={markSlot}
              onOpenTracker={() => setTab('tracker')}
              onOpenLab={(labId) => setTab(`lab-${labId}`)}
              onLabDone={(labId, slotId) => completeLabSlot(labId, slotId)}
              onPlanDay={() => {
                setTab('planner')
                scrollTop()
              }}
              streakStats={streak}
              onFocus={openFocus}
              examCard={
                dayDateKey === planDay.dateKey ? (
                  <ExamTodayCard
                    exams={exams}
                    dateKey={dayDateKey}
                    onToggle={toggleExamItem}
                    onOpen={() => {
                      setTab('exams')
                      scrollTop()
                    }}
                  />
                ) : null
              }
              onOpenDiet={() => setTab('rest')}
              productivity={productivity}
              onToggleTask={toggleTask}
              onOpenProductivity={() => {
                setDeskView('today')
                setTab('productivity')
              }}
              timeFormat={productivity.settings.timeFormat}
              focusVersion={focusVersion}
            />
          )}
          {tab === 'planner' && (
            <PlannerView
              planner={planner}
              store={plannerStoreView}
              progress={progress}
              labs={labs}
              weekStart={weekStart}
              todayKey={planDay.dateKey}
              onWeekChange={handleWeekChange}
              onPickDate={openPlannerDate}
              ambient={ambient}
              onAmbient={setAmbient}
            />
          )}
          {tab === 'rest' && (
            <RestView planner={planner} store={plannerStoreView} weekStart={weekStart} />
          )}
          {tab === 'productivity' && (
            <ProductivityView
              productivity={productivity}
              update={productivityStore.update}
              planner={planner}
              tracker={tracker}
              labs={labs}
              progress={progress}
              todayKey={planDay.dateKey}
              dateKey={planDay.dateKey}
              dayForDate={dayForDate}
              onOpenTab={(nextTab) => {
                setTab(nextTab)
                scrollTop()
              }}
              updateSky={updateSky}
              view={deskView}
              onView={setDeskView}
            />
          )}
          {tab === 'tracker' && (
            <Tracker
              tracker={tracker}
              labs={labs}
              store={trackerStore}
              onAdd={addTopic}
              onRevise={revise}
              onRemove={removeTopic}
              onUpdate={updateTopic}
              onReset={resetTracker}
              onImport={importTracker}
            />
          )}
          {activeLab && (
            <LabView
              lab={activeLab}
              labs={labs}
              store={labStore}
              now={now}
              onChange={(updater) => updateLab(activeLab.id, updater)}
            />
          )}
          {tab === 'admin' && (
            <AdminPanel
              planner={planner}
              tracker={tracker}
              todayKey={planDay.dateKey}
              onUpdatePlanner={guardedPlannerUpdate}
              onSaveSubjects={saveSubjects}
              ambient={ambient}
              onAmbient={setAmbient}
              activeThemeId={activeThemeId}
              onOpenBackup={() => {
                setDeskView('backup')
                setTab('productivity')
                scrollTop()
              }}
              onOpenPlanner={() => {
                setTab('planner')
                scrollTop()
              }}
            />
          )}
          {tab === 'exams' && (
            <ExamPrep exams={exams} todayKey={planDay.dateKey} onChange={setExams} onToggle={toggleExamItem} />
          )}
          {tab === 'guide' && (
            <Guide
              tracker={tracker}
              progress={progress}
              dayForDate={dayForDate}
              planner={planner}
              weekStart={weekStart}
              weekDays={weekDays}
              weekNumber={selectedWeek}
              totalWeeks={totalWeeks}
            />
          )}
        </main>

        <nav className="bottom-nav" aria-label="Quick navigation">
          {[
            { id: 'today', label: 'Today', on: DAY_KEYS.includes(tab), go: goThisWeek, icon: 'M4 6h16M4 12h16M4 18h10' },
            { id: 'tracker', label: 'Revise', on: tab === 'tracker', go: () => setTab('tracker'), icon: 'M4 12a8 8 0 1 0 3-6.2M4 4v4h4' },
            { id: 'exams', label: 'Exams', on: tab === 'exams', go: () => setTab('exams'), icon: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11a1 1 0 1 0 1 1M12 12l8-8' },
            { id: 'productivity', label: 'Tasks', on: tab === 'productivity', go: () => setTab('productivity'), icon: 'M5 12l4 4 10-10' },
            { id: 'planner', label: 'Week', on: tab === 'planner', go: () => setTab('planner'), icon: 'M4 7h16v13H4zM4 11h16M9 3v4M15 3v4' },
            { id: 'rest', label: 'Diet', on: tab === 'rest', go: () => setTab('rest'), icon: 'M6 3v8a3 3 0 0 0 6 0V3M9 3v18M17 3c-2 2-2 6 0 8v10' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={item.on ? 'page' : undefined}
              onClick={() => {
                item.go()
                scrollTop()
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={item.icon} />
              </svg>
              {item.label}
            </button>
          ))}
        </nav>

        <footer className="footer">
          Built for steady weeks, not perfect ones — sleep is part of the plan.
        </footer>

        <PrintWeek
          days={weekDays}
          weekStart={weekStart}
          weekNumber={selectedWeek}
          totalWeeks={totalWeeks}
          semesterName={planner.semester.name}
        />
      </div>

      {focus && (
        <FocusMode
          block={focus}
          alreadyDone={focusDone}
          onDone={() => markSlotDone(focus.dateKey, focus.dayKey, focus.index)}
          onClose={closeFocus}
          quietHours={productivity.settings.quietHours}
          notifyEnabled={productivity.settings.notifications.enabled && productivity.settings.notifications.focus}
        />
      )}

      {updateNotice > 0 && updateNotice !== dismissedNotice && (
        <div className="update-toast" role="status" aria-live="polite">
          <p>
            <b>New version ready</b>
            <span>Reload to switch to the latest build.</span>
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Dismiss update notice"
            onClick={() => setDismissedNotice(updateNotice)}
          >
            ✕
          </button>
        </div>
      )}

      {reminder && (
        <div className="app-toast" role="status" aria-live="polite">
          <div>
            <b>{reminder.title}</b>
            <span>{reminder.body}</span>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Dismiss reminder"
            onClick={() => setReminder(null)}
          >
            ✕
          </button>
        </div>
      )}

      <GlobalSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        weekDays={weekDays}
        tracker={tracker}
        labs={labs}
        productivity={productivity}
        timeFormat={productivity.settings.timeFormat}
        onOpen={openSearchResult}
      />

      <ThemeGallery
        open={galleryOpen}
        onClose={closeGallery}
        mode={activeTheme ? 'manual' : 'auto'}
        themeId={skySettings.themeId || 'auto'}
        defaultThemeId={skySettings.defaultThemeId || 'auto'}
        favourites={skySettings.favourites || []}
        transition={Number.isFinite(skySettings.transition) ? skySettings.transition : 0.6}
        onApply={applyTheme}
        onFavourite={toggleFavourite}
        onDefault={makeDefaultTheme}
        onTransition={(value) => updateSky({ transition: value })}
      />
    </>
  )
}
