import { useSyncExternalStore } from 'react'

/**
 * The theme the selector is previewing on the hero, kept outside App state.
 *
 * A preview is not part of the plan: keeping it in App made every card click
 * re-render the timetable, week bar and tabs. With an external store only the
 * components that read the preview (the hero sky) re-render.
 */
let preview = null
const listeners = new Set()

export function setPreviewTheme(theme) {
  if (preview === theme) return
  preview = theme
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useThemePreview() {
  return useSyncExternalStore(subscribe, () => preview)
}
