import { useEffect, useState } from 'react'

const RECHECK_MS = 5 * 60 * 1000

/**
 * The id of the latest activated service worker notice, or 0 for none.
 *
 * Each new activation gets the next id, so dismissing a notice only hides that
 * one: the next worker to take over raises a fresh notice. A reload starts the
 * count again from 0.
 *
 * One activation surfaces as several signals (waiting, statechange, updatefound,
 * controllerchange), but they all describe the same ServiceWorker object, and a
 * worker activates only once. So remembering the last announced worker is
 * enough: every further signal about it is ignored, while the next activation is
 * a different object and still raises a notice. Nothing is time-based, so a slow
 * or repeated signal can neither hide a new activation nor reopen a dismissed one.
 *
 * The very first install also claims the page, so a page that started without
 * a controller stays quiet: it was loaded from the network and is already
 * current. Only a page that was controlled before the change is an update.
 */
export function useServiceWorkerUpdate() {
  const [noticeId, setNoticeId] = useState(0)

  useEffect(() => {
    const container = 'serviceWorker' in navigator ? navigator.serviceWorker : null
    if (!container) return undefined
    const wasControlled = Boolean(container.controller)
    let awaitingFirstClaim = !wasControlled
    let registration = null
    let announced = null
    const cleanups = []

    const announce = (worker) => {
      if (!worker || worker === announced) return
      announced = worker
      setNoticeId((id) => id + 1)
    }

    const watch = (worker) => {
      if (!worker) return
      const onState = () => {
        if (worker.state === 'activated') announce(worker)
      }
      worker.addEventListener('statechange', onState)
      cleanups.push(() => worker.removeEventListener('statechange', onState))
    }

    container
      .getRegistration()
      .then((found) => {
        if (!found) return
        registration = found
        if (!wasControlled) return
        if (found.waiting) announce(found.waiting)
        watch(found.installing)
        const onUpdateFound = () => {
          if (found.waiting) announce(found.waiting)
          watch(found.installing)
        }
        found.addEventListener('updatefound', onUpdateFound)
        cleanups.push(() => found.removeEventListener('updatefound', onUpdateFound))
      })
      .catch(() => {
        /* offline support is optional */
      })

    const onControllerChange = () => {
      if (awaitingFirstClaim) {
        awaitingFirstClaim = false
        return
      }
      // A real takeover always has a controller at this point. Without one the
      // page simply lost its worker, which is not a new version to reload into.
      announce(container.controller)
    }
    container.addEventListener('controllerchange', onControllerChange)
    cleanups.push(() => container.removeEventListener('controllerchange', onControllerChange))

    // A tab left open all day asks again when it is looked at, not on every switch.
    let lastCheck = Date.now()
    const onVisible = () => {
      if (document.hidden || !registration) return
      if (Date.now() - lastCheck < RECHECK_MS) return
      lastCheck = Date.now()
      registration.update().catch(() => {
        /* try again next time */
      })
    }
    document.addEventListener('visibilitychange', onVisible)
    cleanups.push(() => document.removeEventListener('visibilitychange', onVisible))

    return () => cleanups.forEach((off) => off())
  }, [])

  return noticeId
}
