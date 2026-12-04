import { useRef, useState } from 'react'
import { downloadFile, daysSinceBackup, markBackupTaken } from '../utils/backup.js'
import {
  applyBackupWithPhotos,
  buildBackup,
  downloadBackup,
  parseBackup,
  tasksCsv,
  timetableCsv,
} from '../utils/appBackup.js'
import { dateKeyOf } from '../utils/planDay.js'
import { loadFocusLog, loadFocusSettings, loadFocusStats } from '../utils/focus.js'

/**
 * One file with every store. Nothing is overwritten without an explicit
 * confirmation, and a backup that fails validation changes nothing at all.
 */
export default function BackupPanel({ planner, tracker, labs, productivity, progress, days }) {
  const fileRef = useRef(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(null)
  const lastBackup = daysSinceBackup()

  const exportAll = () => {
    try {
      const payload = buildBackup({
        planner,
        tracker,
        labs,
        productivity,
        progress,
        focus: {
          settings: loadFocusSettings(),
          stats: loadFocusStats(),
          log: loadFocusLog(),
        },
      })
      downloadBackup(payload)
      markBackupTaken()
      setNotice('Backup downloaded as JSON — keep it somewhere safe.')
      setError('')
    } catch (exportError) {
      setError('Could not create the backup file. Try again, or export the CSVs instead.')
    }
  }

  const exportTimetable = () => {
    downloadFile(`timetable-${dateKeyOf(new Date())}.csv`, timetableCsv(days, progress), 'text/csv;charset=utf-8')
    setNotice('Timetable CSV downloaded.')
    setError('')
  }

  const exportTasks = () => {
    downloadFile(`tasks-${dateKeyOf(new Date())}.csv`, tasksCsv(productivity.tasks), 'text/csv;charset=utf-8')
    setNotice('Tasks CSV downloaded.')
    setError('')
  }

  const readFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setNotice('')
    try {
      const text = await file.text()
      const parsed = parseBackup(text)
      setPending({ ...parsed, fileName: file.name })
    } catch (readError) {
      setPending(null)
      setError(readError.message || 'That file could not be read.')
    }
  }

  const restore = async () => {
    if (!pending) return
    const counts = pending.counts
    const confirmed = window.confirm(
      `Replace the current data with this backup?\n\n` +
        `${counts.tasks} tasks · ${counts.deadlines} deadlines · ${counts.topics} tracker topics · ${counts.labs} lab practicals · ${counts.photos} food photos.\n\n` +
        `Your current timetable, tracker, labs, tasks and progress will be overwritten. Export a backup first if you are unsure.`
    )
    if (!confirmed) return
    try {
      await applyBackupWithPhotos(pending.data)
      setNotice('Backup restored — reloading…')
      window.setTimeout(() => window.location.reload(), 700)
    } catch (applyError) {
      setError('The backup could not be written. Your current data is unchanged.')
    }
  }

  return (
    <div className="backup-panel">
      <section className="panel settings-block">
        <p className="eyebrow">Backup</p>
        <p className="form-note">
          A JSON backup contains your timetable, tracker topics, both lab modules, tasks, deadlines,
          progress, focus history, settings, diet and your food photos. It stays on your device.
        </p>
        <div className="backup-actions">
          <button type="button" className="btn btn-primary" onClick={exportAll}>
            ⬇ Download full backup (JSON)
          </button>
          <button type="button" className="btn btn-ghost" onClick={exportTimetable}>
            Export timetable CSV
          </button>
          <button type="button" className="btn btn-ghost" onClick={exportTasks}>
            Export tasks CSV
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            Print weekly timetable
          </button>
        </div>
        <p className="form-note">
          {lastBackup === null
            ? 'No backup taken from this device yet.'
            : lastBackup === 0
              ? 'Last backup: today.'
              : `Last backup: ${lastBackup} day${lastBackup === 1 ? '' : 's'} ago.`}
        </p>
      </section>

      <section className="panel settings-block">
        <p className="eyebrow">Restore</p>
        <p className="form-note">
          Choose a JSON backup exported from this app. It is validated first; if anything is wrong, your
          current data stays exactly as it is.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={readFile}
          aria-label="Choose a backup file"
        />
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          Choose backup file
        </button>

        {pending && (
          <div className="backup-pending">
            <p>
              <b>{pending.fileName}</b>
              {pending.exportedAt ? ` · exported ${new Date(pending.exportedAt).toLocaleString()}` : ''}
            </p>
            <ul>
              <li>{pending.counts.tasks} tasks</li>
              <li>{pending.counts.deadlines} deadlines</li>
              <li>{pending.counts.topics} tracker topics</li>
              <li>{pending.counts.labs} lab practicals</li>
              <li>{pending.counts.photos} food photos</li>
            </ul>
            <div className="backup-actions">
              <button type="button" className="btn btn-danger" onClick={restore}>
                Replace data with this backup
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {notice && (
          <p className="food-notice" role="status">
            ✓ {notice}
          </p>
        )}
        {error && (
          <p className="diet-warn" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="panel settings-block">
        <p className="eyebrow">Storage</p>
        <p className="form-note">
          Everything is saved in this browser (local storage, and photo storage for food pictures).
          Clearing site data removes it — keep a backup if the timetable matters. There is no cloud sync.
        </p>
      </section>
    </div>
  )
}
