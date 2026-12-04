const LABELS = {
  saved: 'Saved',
  saving: 'Saving…',
  dirty: 'Unsaved changes',
  error: 'Save failed',
}

function formatSavedAt(timestamp) {
  if (!timestamp) return ''
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
}

/**
 * The save strip used by the tracker and both labs: honest status text, a manual
 * Save button that always works, and the optional auto-save switch.
 */
export default function SaveBar({ store, label = 'changes', extra = null }) {
  const { status, savedAt, autoSave, setAutoSave, saveNow, error } = store
  const saving = status === 'saving'

  return (
    <div className="save-bar">
      <span className={`save-state is-${status}`} role="status" aria-live="polite">
        <i aria-hidden="true" />
        {LABELS[status]}
        {status === 'saved' && savedAt ? ` · ${formatSavedAt(savedAt)}` : ''}
      </span>

      {error && status === 'error' && <span className="save-failure">{error}</span>}

      <label className="save-auto">
        <input
          type="checkbox"
          checked={autoSave}
          onChange={(event) => setAutoSave(event.target.checked)}
        />
        Auto-save
      </label>

      <button
        type="button"
        className={`btn btn-primary save-button${saving ? ' is-loading' : ''}`}
        onClick={() => saveNow()}
        disabled={saving}
        aria-busy={saving}
      >
        {saving ? LABELS.saving : `Save ${label}`}
      </button>

      {extra}
    </div>
  )
}
