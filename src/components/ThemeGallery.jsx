import { memo, useEffect, useState } from 'react'
import { THEMES, THEME_CATEGORIES, themeById, themePreview } from '../utils/themes.js'
import { setPreviewTheme, useThemePreview } from '../hooks/useThemePreview.js'

const rgb = (hex) => {
  const value = parseInt(hex.slice(1), 16)
  return `${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255}`
}

// Thumbnails are painted from the real sky palette, which costs a short solar
// search per theme. Cache them so the hero never pays for the library at
// startup and reopening the selector is instant.
const PREVIEWS = new Map()
const previewOf = (scene) => {
  if (!PREVIEWS.has(scene.id)) PREVIEWS.set(scene.id, themePreview(scene))
  return PREVIEWS.get(scene.id)
}

/** Miniature of a theme, painted from the same palette the hero uses. */
const Thumb = memo(function Thumb({ scene, preview }) {
  return (
    <span
      className="theme-thumb"
      data-rain={scene.rain > 0.05 ? 'true' : 'false'}
      data-snow={scene.snow > 0.05 ? 'true' : 'false'}
      data-storm={scene.storm >= 0.3 ? 'true' : 'false'}
      data-fire={scene.campfire ? 'true' : 'false'}
      data-stars={preview.stars > 0.15 ? 'true' : 'false'}
      data-galaxy={scene.galaxy > 0.2 ? 'true' : 'false'}
      data-glass={scene.glass ? 'true' : 'false'}
      style={{
        '--thumb-0': preview.top,
        '--thumb-1': preview.mid,
        '--thumb-2': preview.low,
        '--thumb-3': preview.horizon,
        '--thumb-glow': rgb(preview.glow),
        '--thumb-cloud': Math.min(1, 0.15 + preview.clouds).toFixed(2),
        '--thumb-stars': Math.min(1, preview.stars).toFixed(2),
        '--thumb-wind': scene.wind > 40 ? '2.4s' : scene.wind > 24 ? '4s' : '7s',
      }}
    >
      <span className="theme-thumb__sky" />
      <span className="theme-thumb__stars" />
      <span className="theme-thumb__clouds" />
      <span className="theme-thumb__precip" />
      <span className="theme-thumb__bolt" />
      <span className="theme-thumb__fire" />
      <span className="theme-thumb__glass" />
    </span>
  )
})

/**
 * Weather & Atmosphere Themes: the full manual library. Selecting a card
 * previews it on the live hero underneath; Apply commits it to the saved plan.
 * Live weather stays one tap away and is always the default on a fresh plan.
 */
export default function ThemeGallery({
  open,
  onClose,
  mode = 'auto',
  themeId = 'auto',
  defaultThemeId = 'auto',
  favourites = [],
  transition = 0.6,
  onApply,
  onFavourite,
  onDefault,
  onTransition,
}) {
  const [filter, setFilter] = useState('all')
  // The hero preview is the one selection: opening starts from the applied
  // theme, and picking a card previews it without touching the saved plan.
  const previewTheme = useThemePreview()

  useEffect(() => {
    if (open) setPreviewTheme(themeById(themeId))
  }, [open, themeId])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // The drawer is a full-height sheet; hold the page still behind it so the
  // hero preview does not scroll away under the visitor's finger.
  useEffect(() => {
    if (!open) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  if (!open) return null

  const applied = mode === 'manual' ? themeId : 'auto'
  const selected = previewTheme
  const list =
    filter === 'favourites'
      ? THEMES.filter((scene) => favourites.includes(scene.id))
      : filter === 'all'
        ? THEMES
        : THEMES.filter((scene) => scene.category === filter)

  return (
    <div className="theme-drawer" role="dialog" aria-modal="true" aria-label="Weather and atmosphere themes">
      <button type="button" className="theme-drawer__veil" aria-label="Close themes" onClick={onClose} />

      <div className="theme-drawer__panel">
        <header className="theme-drawer__head">
          <div>
            <p className="eyebrow">Weather &amp; atmosphere</p>
            <h3>Themes</h3>
          </div>
          <div className="theme-drawer__meta">
            <span className={`theme-mode${mode === 'manual' ? ' is-manual' : ''}`}>
              {mode === 'manual' ? 'Manual theme' : 'Automatic live weather'}
            </span>
            {mode === 'manual' && (
              <button type="button" className="btn theme-live" onClick={() => onApply?.(null)}>
                Live weather
              </button>
            )}
            <button type="button" className="btn btn-icon" aria-label="Close theme gallery" onClick={onClose}>
              ✕
            </button>
          </div>
        </header>

        <p className="theme-drawer__note">
          {mode === 'manual'
            ? 'A theme is overriding the live sky. Return to live weather at any time — your timetable is untouched.'
            : 'Live weather follows the real conditions for your location. Pick any theme to override it.'}
        </p>

        <div className="theme-filters" role="tablist" aria-label="Theme categories">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`theme-filter${filter === 'all' ? ' is-on' : ''}`}
            onClick={() => setFilter('all')}
          >
            All <b>{THEMES.length}</b>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'favourites'}
            className={`theme-filter${filter === 'favourites' ? ' is-on' : ''}`}
            onClick={() => setFilter('favourites')}
          >
            ★ Favourites <b>{favourites.length}</b>
          </button>
          {THEME_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={filter === category.id}
              className={`theme-filter${filter === category.id ? ' is-on' : ''}`}
              onClick={() => setFilter(category.id)}
            >
              <span aria-hidden="true">{category.icon}</span> {category.name}
            </button>
          ))}
        </div>

        <div className="theme-grid">
          {list.map((scene) => {
            const isPreview = previewTheme?.id === scene.id
            const isApplied = applied === scene.id
            const isDefault = defaultThemeId === scene.id
            const isFavourite = favourites.includes(scene.id)
            const sample = previewOf(scene)
            return (
              <div
                key={scene.id}
                className={`theme-card${isPreview ? ' is-preview' : ''}${isApplied ? ' is-applied' : ''}`}
              >
                <button
                  type="button"
                  className="theme-card__main"
                  aria-pressed={isPreview}
                  onClick={() => setPreviewTheme(scene)}
                >
                  <Thumb scene={scene} preview={sample} />
                  <span className="theme-card__text">
                    <strong>{scene.name}</strong>
                    <small>{scene.note}</small>
                  </span>
                  {(isApplied || isDefault) && (
                    <span className="theme-card__badges">
                      {isApplied && <em>Active</em>}
                      {isDefault && <em>Default</em>}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={`theme-fav${isFavourite ? ' is-on' : ''}`}
                  aria-pressed={isFavourite}
                  aria-label={`${isFavourite ? 'Remove' : 'Save'} ${scene.name} ${isFavourite ? 'from' : 'to'} favourites`}
                  onClick={() => onFavourite?.(scene.id)}
                >
                  {isFavourite ? '★' : '☆'}
                </button>
              </div>
            )
          })}
          {list.length === 0 && (
            <p className="theme-empty">
              No saved themes yet. Tap the star on any card to keep it here.
            </p>
          )}
        </div>

        <footer className="theme-drawer__foot">
          <label className="theme-transition">
            <span>
              Transition <b>{Math.round(transition * 100)}%</b>
            </span>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(transition * 100)}
              onChange={(event) => onTransition?.(Number(event.target.value) / 100)}
            />
            <small>{transition <= 0.02 ? 'Instant change' : 'Smooth cross-fade between themes'}</small>
          </label>

          {selected ? (
            <div className="theme-selected">
              <div>
                <strong>{selected.name}</strong>
                <small>Previewing on the hero above — nothing saved yet.</small>
              </div>
              <div className="theme-actions">
                <button type="button" className="btn" onClick={() => onDefault?.(selected.id)}>
                  {defaultThemeId === selected.id ? '✓ Saved default' : 'Make default'}
                </button>
                <button type="button" className="btn btn-primary" onClick={() => onApply?.(selected.id)}>
                  Apply theme
                </button>
              </div>
            </div>
          ) : (
            <div className="theme-selected">
              <div>
                <strong>Automatic live weather</strong>
                <small>Real conditions, real sun and moon for your location.</small>
              </div>
              <div className="theme-actions">
                <button type="button" className="btn btn-primary" onClick={() => onApply?.(null)}>
                  Use live weather
                </button>
              </div>
            </div>
          )}
        </footer>
      </div>
    </div>
  )
}
