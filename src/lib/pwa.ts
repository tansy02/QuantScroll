// Service-worker registration and the "update ready" flow. See sw/sw.template.js.
import { useSyncExternalStore } from 'react'

type State = { ready: boolean; controlled: boolean; swVersion: string | null; error: string | null }
let state: State = { ready: false, controlled: false, swVersion: null, error: null }
let waiting: ServiceWorker | null = null
const subs = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  subs.forEach((f) => f())
}

function askVersion(sw: ServiceWorker | null) {
  if (!sw) return
  const ch = new MessageChannel()
  ch.port1.onmessage = (e) => set({ swVersion: String(e.data) })
  sw.postMessage('VERSION', [ch.port2])
}

export function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  if (!(location.protocol === 'https:' || location.hostname === 'localhost')) return
  const sw = navigator.serviceWorker
  set({ controlled: !!sw.controller })
  askVersion(sw.controller)
  let reloading = false
  sw.addEventListener('controllerchange', () => {
    // only reload if the user asked for the update (first install also fires this)
    if (reloading || !state.ready) return
    reloading = true
    location.reload()
  })
  const onLoad = async () => {
    try {
      const reg = await sw.register('./sw.js')
      const track = (w: ServiceWorker | null) => {
        if (!w) return
        const check = () => {
          // a waiting worker while another one controls the page = an update is ready
          if (w.state === 'installed' && sw.controller) {
            waiting = w
            set({ ready: true })
          }
        }
        check()
        w.addEventListener('statechange', check)
      }
      track(reg.waiting)
      track(reg.installing)
      reg.addEventListener('updatefound', () => track(reg.installing))
      // look for updates when the app comes back to the foreground (iPad apps are rarely relaunched)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {})
      })
      if (!sw.controller) sw.ready.then((r) => { set({ controlled: true }); askVersion(r.active) })
    } catch (e) {
      // e.g. inside a sandboxed artifact frame: the app still works, just not offline
      set({ error: String((e as Error)?.message ?? e) })
    }
  }
  if (document.readyState === 'complete') onLoad()
  else window.addEventListener('load', onLoad)
}

export function applyUpdate() {
  if (waiting) waiting.postMessage('SKIP_WAITING')
}

export function usePwa(): State {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
  )
}

/** Ask the browser not to evict our storage under pressure. Best effort; Safari may ignore it. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist()
  } catch {
    /* ignore */
  }
  return null
}

export const APP_VERSION = __APP_VERSION__
export const CONTENT_VERSION = __CONTENT_VERSION__
