import { useState } from 'react'
import { THEMES, THEME_CATEGORIES } from '../utils/themes.js'
import {
  loadFocusSettings,
  loadFocusStats,
  notificationPermission,
  notificationsSupported,
  requestFocusNotifications,
  sanitizeFocusSettings,
  saveFocusSettings,
} from '../utils/focus.js'
import { durationLabel } from '../utils/productivity.js'

const FOCUS_PRESETS = [
  { id: '25', label: '25 / 5', focusMinutes: 25, shortBreakMinutes: 5 },
  { id: '50', label: '50 / 10', focusMinutes: 50, shortBreakMinutes: 10 },
  { id: '90', label: '90 / 15', focusMinutes: 90, shortBreakMinutes: 15 },
]

function Toggle({ label, checked, onChange }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  )
}

/** Personalization, focus defaults, notifications and dashboard widgets. */
export default function SettingsPanel({ productivity, update, planner, updateSky }) {
  const settings = productivity.settings
  const sky = planner.settings.sky || {}
  const [focus, setFocus] = useState(loadFocusSettings)
  const [focusStats] = useState(loadFocusStats)
  const [permission, setPermission] = useState(notificationPermission)
  const [notice, setNotice] = useState('')

  const patchSettings = (patch) => update((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
  const patchNested = (key, patch) =>
    update((prev) => ({
      ...prev,
      settings: { ...prev.settings, [key]: { ...prev.settings[key], ...patch } },
    }))

  const applyFocus = (patch) => {
    const next = sanitizeFocusSettings({ ...focus, ...patch })
    setFocus(next)
    saveFocusSettings(next)
  }

  const askPermission = async () => {
    const result = await requestFocusNotifications()
    setPermission(result)
    if (result === 'granted') {
      patchNested('notifications', { enabled: true })
      setNotice('Desktop notifications enabled')
    } else if (result === 'denied') {
      setNotice('Notifications were blocked — reminders will stay inside the app')
    }
  }

  const activeTheme = sky.themeMode === 'manual' && sky.themeId !== 'auto' ? sky.themeId : 'auto'

  return (
    <div className="settings-panel">
      {notice && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}

      <section className="panel settings-block">
        <p className="eyebrow">Appearance &amp; defaults</p>
        <div className="field-row">
          <label className="field">
            <span>Preferred theme</span>
            <select
              value={activeTheme}
              onChange={(event) => {
                const value = event.target.value
                updateSky({
                  themeMode: value === 'auto' ? 'auto' : 'manual',
                  themeId: value === 'auto' ? 'auto' : value,
                })
              }}
            >
              <option value="auto">Automatic live weather</option>
              {THEME_CATEGORIES.map((category) => {
                const themes = THEMES.filter((theme) => theme.category === category.id)
                if (!themes.length) return null
                return (
                  <optgroup key={category.id} label={`${category.icon} ${category.name}`}>
                    {themes.map((theme) => (
                      <option key={theme.id} value={theme.id}>
                        {theme.name}
                      </option>
                    ))}
                  </optgroup>
                )
              })}
            </select>
          </label>
          <label className="field">
            <span>Default view on open</span>
            <select
              value={settings.defaultView}
              onChange={(event) => patchSettings({ defaultView: event.target.value })}
            >
              <option value="today">Today’s timetable</option>
              <option value="planner">Planner</option>
              <option value="productivity">Tasks desk</option>
            </select>
          </label>
          <label className="field">
            <span>Week start (reports &amp; tasks)</span>
            <select
              value={settings.weekStart}
              onChange={(event) => patchSettings({ weekStart: event.target.value })}
            >
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
            </select>
          </label>
          <label className="field">
            <span>Time format</span>
            <select
              value={settings.timeFormat}
              onChange={(event) => patchSettings({ timeFormat: event.target.value })}
            >
              <option value="24">24-hour (14:30)</option>
              <option value="12">12-hour (2:30 PM)</option>
            </select>
          </label>
          <label className="field">
            <span>Default task length</span>
            <div className="settings-inline">
              <input
                type="number"
                min="5"
                max="240"
                step="5"
                value={settings.defaultTaskMinutes}
                onChange={(event) => patchSettings({ defaultTaskMinutes: Number(event.target.value) })}
              />
              <span className="form-note">{durationLabel(settings.defaultTaskMinutes)}</span>
            </div>
          </label>
        </div>
        <p className="form-note">
          The timetable itself always uses a Monday–Sunday week; reports follow the week start you pick.
          Focus and notification settings below are saved on this device.
        </p>
      </section>

      <section className="panel settings-block">
        <p className="eyebrow">Focus timer</p>
        <div className="settings-presets">
          {FOCUS_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`btn${focus.focusMinutes === preset.focusMinutes && focus.shortBreakMinutes === preset.shortBreakMinutes ? ' is-on' : ''}`}
              onClick={() => applyFocus(preset)}
            >
              {preset.label}
            </button>
          ))}
          <span className="form-note">Current: {focus.focusMinutes} / {focus.shortBreakMinutes}</span>
        </div>
        <div className="field-row">
          <label className="field">
            <span>Focus minutes</span>
            <input
              type="number"
              min="1"
              max="180"
              value={focus.focusMinutes}
              onChange={(event) => applyFocus({ focusMinutes: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Short break</span>
            <input
              type="number"
              min="1"
              max="60"
              value={focus.shortBreakMinutes}
              onChange={(event) => applyFocus({ shortBreakMinutes: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Long break</span>
            <input
              type="number"
              min="1"
              max="90"
              value={focus.longBreakMinutes}
              onChange={(event) => applyFocus({ longBreakMinutes: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Long break every</span>
            <input
              type="number"
              min="2"
              max="12"
              value={focus.longBreakEvery}
              onChange={(event) => applyFocus({ longBreakEvery: event.target.value })}
            />
          </label>
        </div>
        <p className="form-note">
          {focusStats.completed} focus session{focusStats.completed === 1 ? '' : 's'} completed on this
          device. Open a study block and choose Focus to start the timer.
        </p>
      </section>

      <section className="panel settings-block">
        <p className="eyebrow">Notifications</p>
        <Toggle
          label="Enable reminders"
          checked={settings.notifications.enabled}
          onChange={(value) => patchNested('notifications', { enabled: value })}
        />
        <div className="settings-grid">
          <Toggle
            label="Study sessions"
            checked={settings.notifications.study}
            onChange={(value) => patchNested('notifications', { study: value })}
          />
          <Toggle
            label="Exams &amp; assignments"
            checked={settings.notifications.deadlines}
            onChange={(value) => patchNested('notifications', { deadlines: value })}
          />
          <Toggle
            label="Lab deadlines"
            checked={settings.notifications.labs}
            onChange={(value) => patchNested('notifications', { labs: value })}
          />
          <Toggle
            label="Focus timer alerts"
            checked={settings.notifications.focus}
            onChange={(value) => patchNested('notifications', { focus: value })}
          />
        </div>
        <label className="field settings-lead">
          <span>Remind me before</span>
          <input
            type="number"
            min="0"
            max="240"
            step="5"
            value={settings.notifications.leadMinutes}
            onChange={(event) => patchNested('notifications', { leadMinutes: Number(event.target.value) })}
          />
          <span className="form-note">minutes (0 = at the start time)</span>
        </label>

        {!notificationsSupported() ? (
          <p className="diet-warn">
            This browser does not support desktop notifications. Reminders still appear inside the app
            while it is open.
          </p>
        ) : permission === 'granted' ? (
          <p className="form-note">Desktop notifications are allowed for this site.</p>
        ) : permission === 'denied' ? (
          <p className="diet-warn">
            Notifications are blocked in your browser settings, so reminders appear only inside the app. To
            allow them, open the site settings for this page and enable notifications.
          </p>
        ) : (
          <p className="form-note">
            <button type="button" className="btn btn-ghost btn-sm" onClick={askPermission}>
              Allow desktop notifications
            </button>{' '}
            If you skip this, reminders stay in-app — nothing is lost.
          </p>
        )}
      </section>

      <section className="panel settings-block">
        <p className="eyebrow">Quiet hours</p>
        <Toggle
          label="Silence reminders during quiet hours"
          checked={settings.quietHours.enabled}
          onChange={(value) => patchNested('quietHours', { enabled: value })}
        />
        <div className="field-row">
          <label className="field">
            <span>From</span>
            <input
              type="time"
              value={settings.quietHours.start}
              onChange={(event) => patchNested('quietHours', { start: event.target.value })}
            />
          </label>
          <label className="field">
            <span>To</span>
            <input
              type="time"
              value={settings.quietHours.end}
              onChange={(event) => patchNested('quietHours', { end: event.target.value })}
            />
          </label>
        </div>
        <p className="form-note">Quiet hours wrap past midnight, so 22:00–07:00 works as expected.</p>
      </section>

      <section className="panel settings-block">
        <p className="eyebrow">Dashboard widgets</p>
        <div className="settings-grid">
          <Toggle
            label="Today’s tasks"
            checked={settings.dashboard.tasks}
            onChange={(value) => patchNested('dashboard', { tasks: value })}
          />
          <Toggle
            label="Deadlines"
            checked={settings.dashboard.deadlines}
            onChange={(value) => patchNested('dashboard', { deadlines: value })}
          />
          <Toggle
            label="Focus summary"
            checked={settings.dashboard.focus}
            onChange={(value) => patchNested('dashboard', { focus: value })}
          />
          <Toggle
            label="Diet summary"
            checked={settings.dashboard.diet}
            onChange={(value) => patchNested('dashboard', { diet: value })}
          />
        </div>
        <p className="form-note">Widgets show on today’s timetable view only; hiding one never deletes its data.</p>
      </section>
    </div>
  )
}
