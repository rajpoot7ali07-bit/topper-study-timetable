import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { initPhotoStore, migrateLegacyPhotos } from './utils/photoStore.js'
import { PLANNER_KEY } from './utils/planner.js'
import './styles.css'
import './diet-visual.css'
import './productivity.css'
import './themes.css'

// Food photos load from IndexedDB before the first paint, and photos that
// older versions kept inside the plan are moved there once. Neither step can
// block the app: if photo storage is unavailable the timetable still opens.
async function start() {
  try {
    await initPhotoStore()
    await migrateLegacyPhotos(PLANNER_KEY)
  } catch (error) {
    /* photos are optional; the app must always open */
  }
  createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
}

start()

// Offline app shell: only for http(s) builds (file:// cannot register a worker).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline support is a bonus; never block the app */
    })
  })
}
