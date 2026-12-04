import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { DAYS } from '../data.js'
import { detectSubject } from '../utils/stats.js'
import { chime } from '../utils/sound.js'
import { formatDuration, parseSlotTime } from '../utils/time.js'
import { inQuietHours } from '../utils/productivity.js'
import {
  blockKeyOf,
  loadFocusSession,
  loadFocusSettings,
  loadFocusStats,
  logFocusSession,
  notificationPermission,
  notifyFocus,
  requestFocusNotifications,
  sanitizeFocusSettings,
  saveFocusSession,
  saveFocusSettings,
  saveFocusStats,
} from '../utils/focus.js'

const SIZE = 200
const STROKE = 8
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const WORK_TYPES = new Set(['class', 'study', 'night'])

const pad = (value) => String(value).padStart(2, '0')

function timerText(seconds) {
  const total = Math.max(0, Math.round(seconds))
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

function phaseSeconds(settings, phase) {
  if (phase === 'long') return settings.longBreakMinutes * 60
  if (phase === 'short') return settings.shortBreakMinutes * 60
  return settings.focusMinutes * 60
}

function blockMinutes(slot) {
  const range = parseSlotTime(slot?.time)
  if (!range || range.point) return null
  return Math.max(0, range.end - range.start)
}

/** Next work block after this one, for the break screen's "up next" hint. */
function nextWorkAfter(block) {
  const dayIndex = DAYS.findIndex((day) => day.key === block.dayKey)
  if (dayIndex < 0) return null

  const day = DAYS[dayIndex]
  for (let index = block.index + 1; index < day.slots.length; index += 1) {
    if (WORK_TYPES.has(day.slots[index].type)) {
      return { day: day.title, slot: day.slots[index] }
    }
  }

  const nextDay = DAYS[(dayIndex + 1) % DAYS.length]
  const slot = nextDay.slots.find((item) => WORK_TYPES.has(item.type))
  return slot ? { day: nextDay.title, slot } : null
}

/**
 * Restores a persisted session without mutating storage (StrictMode may run the
 * initializer twice). If the timestamped timer ended while the page was closed,
 * it resolves to the correct break/focus phase.
 */
function restoreFocusState(saved, settings) {
  const stats = loadFocusStats()
  const fresh = {
    phase: 'work',
    left: settings.focusMinutes * 60,
    length: settings.focusMinutes * 60,
    running: false,
    completed: stats.completed,
    marked: false,
    note: '',
    expired: false,
    endedPhase: null,
  }
  if (!saved) return fresh

  const savedCompleted = Number.isFinite(saved.completed)
    ? Math.max(0, Math.round(saved.completed))
    : stats.completed
  let phase = saved.phase
  let completed = Math.max(savedCompleted, stats.completed)
  let marked = Boolean(saved.marked)
  let running = Boolean(saved.running && Number.isFinite(saved.endsAt))
  let length =
    Number.isFinite(saved.length) && saved.length > 0 ? saved.length : phaseSeconds(settings, phase)
  let left = Number.isFinite(saved.remaining) ? Math.max(0, saved.remaining) : length
  let note = ''
  let expired = false
  let endedPhase = null

  if (running) {
    left = Math.max(0, Math.ceil((saved.endsAt - Date.now()) / 1000))
    if (left <= 0) {
      running = false
      expired = true
      endedPhase = phase
      if (phase === 'work') {
        completed += 1
        phase = completed % settings.longBreakEvery === 0 ? 'long' : 'short'
        length = phaseSeconds(settings, phase)
        left = length
        note =
          'That focus session finished while you were away. Take the break, then confirm the block if it is done.'
      } else {
        phase = 'work'
        length = phaseSeconds(settings, phase)
        left = length
        note = 'That break finished while you were away. Start the next round when you are ready.'
      }
    }
  } else if (left <= 0) {
    length = phaseSeconds(settings, phase)
    left = length
  }

  return { phase, left, length, running, completed, marked, note, expired, endedPhase }
}

/**
 * Distraction-free study overlay. The Pomodoro runs on timestamped ends, never a
 * blind counter, and only an explicit completion/confirmation marks the block.
 */
export default function FocusMode({
  block,
  alreadyDone,
  onDone,
  onClose,
  quietHours = null,
  notifyEnabled = true,
}) {
  const panelRef = useRef(null)
  const primaryRef = useRef(null)
  const recoveredRef = useRef(false)
  const gradientId = `focus-${useId().replace(/:/g, '')}`

  const [settings, setSettings] = useState(loadFocusSettings)
  const [saved] = useState(() => {
    const session = loadFocusSession()
    return session && session.blockKey === blockKeyOf(block) ? session : null
  })
  const [initial] = useState(() => restoreFocusState(saved, settings))
  const [phase, setPhase] = useState(initial.phase)
  const [left, setLeft] = useState(initial.left)
  const [length, setLength] = useState(initial.length)
  const [running, setRunning] = useState(initial.running)
  const [completed, setCompleted] = useState(initial.completed)
  const [marked, setMarked] = useState(initial.marked || alreadyDone)
  const [note, setNote] = useState(initial.note)
  const [showSettings, setShowSettings] = useState(false)
  const [draft, setDraft] = useState(settings)
  const [permission, setPermission] = useState(notificationPermission)

  const endAt = useRef(initial.running && Number.isFinite(saved?.endsAt) ? saved.endsAt : 0)
  const startedRef = useRef(Boolean(saved) || initial.running)
  const blockKey = blockKeyOf(block)
  const subject = detectSubject(block.slot.label) || 'Study session'
  const lengthMinutes = blockMinutes(block.slot)
  const upNext = nextWorkAfter(block)

  // A timer that ran out while the page was closed still counts as a completed
  // focus round, and is logged once.
  useEffect(() => {
    if (!initial.expired || initial.endedPhase !== 'work' || !saved || recoveredRef.current) return
    recoveredRef.current = true
    saveFocusStats({ completed: initial.completed })
    logFocusSession({
      at: Date.now(),
      dateKey: saved.block?.dateKey || block.dateKey,
      dayKey: saved.block?.dayKey || block.dayKey,
      index: saved.block?.index ?? block.index,
      task: saved.block?.slot?.label || block.slot.label,
      minutes: settings.focusMinutes,
      marked: initial.marked,
      resumed: true,
    })
  }, [block, initial, saved, settings.focusMinutes])

  const confirmBlock = useCallback(() => {
    if (!marked && !alreadyDone) {
      onDone()
      setMarked(true)
      return true
    }
    return false
  }, [alreadyDone, marked, onDone])

  const completeWork = useCallback(
    (confirm) => {
      if (phase !== 'work') return
      startedRef.current = true
      if (confirm) confirmBlock()

      const nextCompleted = completed + 1
      const nextPhase = nextCompleted % settings.longBreakEvery === 0 ? 'long' : 'short'
      const nextLength = phaseSeconds(settings, nextPhase)

      setRunning(false)
      setCompleted(nextCompleted)
      setPhase(nextPhase)
      setLength(nextLength)
      setLeft(nextLength)
      setNote('')
      saveFocusStats({ completed: nextCompleted })
      logFocusSession({
        at: Date.now(),
        dateKey: block.dateKey,
        dayKey: block.dayKey,
        index: block.index,
        task: block.slot.label,
        minutes: settings.focusMinutes,
        marked: confirm || marked || alreadyDone,
      })
      if (notifyEnabled && !inQuietHours(quietHours)) {
        notifyFocus(
          'Focus session complete',
          `Time for a ${nextPhase === 'long' ? settings.longBreakMinutes : settings.shortBreakMinutes}-minute break.`
        )
      }
      chime()
    },
    [alreadyDone, block, completed, confirmBlock, marked, notifyEnabled, phase, quietHours, settings]
  )

  // One interval, driven by the stored end timestamp. It is cleared on pause,
  // phase change and unmount, and catches up after background-tab throttling.
  useEffect(() => {
    if (!running) return undefined

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000))
      setLeft(remaining)
      if (remaining > 0) return

      if (phase === 'work') {
        completeWork(false)
      } else {
        const nextLength = phaseSeconds(settings, 'work')
        setRunning(false)
        setPhase('work')
        setLength(nextLength)
        setLeft(nextLength)
        setNote('Break finished — start the next round when you are ready.')
        if (notifyEnabled && !inQuietHours(quietHours)) {
          notifyFocus('Break over', 'Ready for the next focus round?')
        }
        chime()
      }
    }

    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [completeWork, notifyEnabled, phase, quietHours, running, settings])

  // Persist paused/upcoming state. Running sessions are saved at start with
  // their absolute end timestamp, so a refresh can restore them exactly.
  useEffect(() => {
    if (running || !startedRef.current) return
    saveFocusSession({
      blockKey,
      block,
      phase,
      endsAt: null,
      remaining: left,
      length,
      running: false,
      completed,
      marked,
    })
  }, [block, blockKey, completed, left, length, marked, phase, running])

  // Lock the page, keep keyboard focus inside the dialog and restore it on exit.
  useEffect(() => {
    const panel = panelRef.current
    const previous = document.activeElement
    const previousOverflow = document.body.style.overflow

    document.documentElement.dataset.focus = 'true'
    document.body.style.overflow = 'hidden'
    primaryRef.current?.focus()

    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !panel) return
      const nodes = Array.from(
        panel.querySelectorAll(
          'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((node) => node.offsetParent !== null)
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      delete document.documentElement.dataset.focus
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [onClose])

  function start() {
    const remaining = left > 0 ? left : length
    startedRef.current = true
    endAt.current = Date.now() + remaining * 1000
    setLeft(remaining)
    setRunning(true)
    setNote('')
    saveFocusSession({
      blockKey,
      block,
      phase,
      endsAt: endAt.current,
      remaining,
      length,
      running: true,
      completed,
      marked,
    })
  }

  function pause() {
    setLeft(Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000)))
    setRunning(false)
  }

  function resetTimer() {
    const nextLength = phaseSeconds(settings, phase)
    endAt.current = 0
    setRunning(false)
    setLeft(nextLength)
    setLength(nextLength)
    setNote('Timer reset.')
  }

  /** Skipping work is not a completed session; skipping a break returns to work. */
  function skipPhase() {
    endAt.current = 0
    setRunning(false)
    if (phase === 'work') {
      const nextLength = phaseSeconds(settings, 'short')
      setPhase('short')
      setLength(nextLength)
      setLeft(nextLength)
      setNote('Focus round skipped — no session counted.')
    } else {
      const nextLength = phaseSeconds(settings, 'work')
      setPhase('work')
      setLength(nextLength)
      setLeft(nextLength)
      setNote('Break skipped.')
    }
  }

  function backToFocus() {
    const nextLength = phaseSeconds(settings, 'work')
    startedRef.current = true
    setRunning(false)
    setPhase('work')
    setLength(nextLength)
    setLeft(nextLength)
    setNote('')
  }

  function toggleSettings() {
    if (!showSettings) setDraft(settings)
    setShowSettings(!showSettings)
  }

  function applySettings() {
    const clean = sanitizeFocusSettings(draft)
    saveFocusSettings(clean)
    setSettings(clean)
    setDraft(clean)
    setShowSettings(false)

    if (running) {
      setNote('New durations apply from the next phase.')
      return
    }
    if (left === phaseSeconds(settings, phase)) {
      const nextLength = phaseSeconds(clean, phase)
      setLength(nextLength)
      setLeft(nextLength)
    }
  }

  async function enableNotifications() {
    const result = await requestFocusNotifications()
    setPermission(result)
    if (result === 'granted') {
      notifyFocus('Notifications on', 'You will get an alert when a focus timer ends.')
    }
  }

  const fraction = length ? Math.min(1, Math.max(0, left / length)) : 0
  const offset = CIRCUMFERENCE * (1 - fraction)
  const phaseLabel =
    phase === 'work'
      ? `Focus · ${settings.focusMinutes} min`
      : phase === 'long'
        ? `Long break · ${settings.longBreakMinutes} min`
        : `Break · ${settings.shortBreakMinutes} min`
  const primaryLabel = running
    ? phase === 'work'
      ? 'Pause'
      : 'Pause break'
    : left === length
      ? phase === 'work'
        ? 'Start focus'
        : phase === 'long'
          ? 'Start long break'
          : 'Start break'
      : phase === 'work'
        ? 'Resume'
        : 'Resume break'

  return (
    <div className="focus-overlay" role="dialog" aria-modal="true" aria-labelledby="focus-title">
      <div className="focus-panel" ref={panelRef}>
        <header className="focus-head">
          <div>
            <p className="eyebrow">Focus mode</p>
            <h2 id="focus-title">{subject}</h2>
          </div>
          <div className="focus-head-actions">
            <button
              type="button"
              className={`btn btn-icon${showSettings ? ' is-on' : ''}`}
              aria-expanded={showSettings}
              aria-label="Timer settings"
              onClick={toggleSettings}
            >
              ⚙
            </button>
            <button
              type="button"
              className="btn btn-icon focus-close"
              onClick={onClose}
              aria-label="Exit focus mode"
            >
              ✕
            </button>
          </div>
        </header>

        <p className="focus-task">{block.slot.label}</p>
        <p className="focus-meta">
          <span>{block.slot.time}</span>
          {lengthMinutes ? <span>{formatDuration(lengthMinutes)} block</span> : null}
          <span>{settings.focusMinutes} min pomodoro</span>
          <span className={`focus-status${block.live ? ' is-live' : ''}`}>
            {block.live ? 'In progress now' : 'Upcoming'}
          </span>
        </p>

        {showSettings && (
          <section className="focus-settings" aria-label="Focus timer settings">
            <div className="focus-settings-grid">
              <label className="focus-field">
                <span>Focus</span>
                <input
                  type="number"
                  min="1"
                  max="180"
                  inputMode="numeric"
                  value={draft.focusMinutes}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, focusMinutes: event.target.value }))
                  }
                />
                <span className="focus-unit">min</span>
              </label>
              <label className="focus-field">
                <span>Short break</span>
                <input
                  type="number"
                  min="1"
                  max="60"
                  inputMode="numeric"
                  value={draft.shortBreakMinutes}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, shortBreakMinutes: event.target.value }))
                  }
                />
                <span className="focus-unit">min</span>
              </label>
              <label className="focus-field">
                <span>Long break</span>
                <input
                  type="number"
                  min="1"
                  max="90"
                  inputMode="numeric"
                  value={draft.longBreakMinutes}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, longBreakMinutes: event.target.value }))
                  }
                />
                <span className="focus-unit">min</span>
              </label>
              <label className="focus-field">
                <span>Long break after</span>
                <input
                  type="number"
                  min="2"
                  max="12"
                  inputMode="numeric"
                  value={draft.longBreakEvery}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, longBreakEvery: event.target.value }))
                  }
                />
                <span className="focus-unit">rounds</span>
              </label>
            </div>

            <p className="focus-notify">
              {permission === 'granted' ? (
                'Desktop notifications are on.'
              ) : permission === 'denied' ? (
                'Notifications are blocked in your browser settings.'
              ) : permission === 'unsupported' ? (
                'This browser does not support desktop notifications.'
              ) : (
                <>
                  <button type="button" className="btn" onClick={enableNotifications}>
                    Enable notifications
                  </button>
                  <span>Get an alert when a timer ends, even in another tab.</span>
                </>
              )}
            </p>

            <div className="focus-settings-actions">
              <button type="button" className="btn btn-primary" onClick={applySettings}>
                Apply
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setDraft(settings)
                  setShowSettings(false)
                }}
              >
                Cancel
              </button>
            </div>
          </section>
        )}

        <p className="focus-round">
          Round {(completed % settings.longBreakEvery) + 1} of {settings.longBreakEvery} ·{' '}
          {completed} session{completed === 1 ? '' : 's'} completed
        </p>

        <div
          className={`focus-timer${phase !== 'work' ? ' is-break' : ''}${
            phase === 'long' ? ' is-long' : ''
          }`}
          role="timer"
          aria-label={`${phase === 'work' ? 'Focus' : 'Break'} timer, ${timerText(left)} remaining`}
        >
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} aria-hidden="true">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffe0b8" />
                <stop offset="55%" stopColor="#f7b267" />
                <stop offset="100%" stopColor="#ff8f6b" />
              </linearGradient>
            </defs>
            <circle
              className="focus-track"
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              strokeWidth={STROKE}
            />
            <circle
              className="focus-value"
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={phase === 'work' ? `url(#${gradientId})` : phase === 'long' ? '#a78bfa' : '#43d6a1'}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          </svg>
          <span className="focus-time">{timerText(left)}</span>
          <span className="focus-phase">{phaseLabel}</span>
        </div>

        {note && (
          <p className="focus-note" role="status">
            {note}
          </p>
        )}

        {phase !== 'work' ? (
          <>
            <p className="focus-break" role="status">
              <strong>Session complete.</strong>{' '}
              {phase === 'long'
                ? `Long break: ${settings.longBreakMinutes} minutes.`
                : `Short break: ${settings.shortBreakMinutes} minutes.`}{' '}
              Stand up, stretch and drink some water before the next block.
            </p>
            <div className="focus-break-actions">
              <button
                type="button"
                className="btn"
                onClick={confirmBlock}
                disabled={marked || alreadyDone}
              >
                {marked || alreadyDone ? 'Block marked complete ✓' : 'Mark block complete'}
              </button>
              {upNext && (
                <p className="focus-upnext">
                  Up next: <strong>{upNext.slot.label}</strong> · {upNext.day}
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="focus-hint">
            Pomodoro rhythm: {settings.focusMinutes} minutes of undivided work, then a{' '}
            {settings.shortBreakMinutes}-minute break — a longer {settings.longBreakMinutes}-minute
            break every {settings.longBreakEvery} rounds. Complete Session confirms the block.
          </p>
        )}

        <div className="focus-actions">
          <button
            ref={primaryRef}
            type="button"
            className="btn btn-primary"
            onClick={running ? pause : start}
          >
            {primaryLabel}
          </button>
          {phase === 'work' ? (
            <button type="button" className="btn" onClick={() => completeWork(true)}>
              Complete session
            </button>
          ) : (
            <button type="button" className="btn" onClick={backToFocus}>
              Back to focus
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={resetTimer}>
            Reset
          </button>
          <button type="button" className="btn btn-ghost" onClick={skipPhase}>
            Skip {phase === 'work' ? 'to break' : 'break'}
          </button>
          <button type="button" className="btn btn-ghost focus-exit" onClick={onClose}>
            Exit focus mode
          </button>
        </div>
      </div>
    </div>
  )
}
