import { applyUpdate, usePwa } from '../lib/pwa'
import { useStore } from '../state/store'
import { go } from '../state/router'

/** One-line banners for things the user must know about: an update, or a storage problem. */
export function StatusBanner() {
  const pwa = usePwa()
  const { persisted, readOnly, loadStatus } = useStore()
  const row = 'flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-[14px]'
  if (pwa.ready)
    return (
      <div className={`${row} border-accent/40 bg-accent/10 text-ink`} role="status">
        <span>A new version of QuantScroll is ready. Your progress and comments are kept.</span>
        <button onClick={applyUpdate} className="ml-auto min-h-9 rounded-full bg-accent px-4 font-semibold text-accent-ink">Update now</button>
      </div>
    )
  if (readOnly || loadStatus === 'recovered' || !persisted)
    return (
      <div className={`${row} border-warn/40 bg-warn/10 text-ink`} role="alert">
        <span>{readOnly ? 'Saved data is from a newer version, so this copy will not change it.' : loadStatus === 'recovered' ? 'Some saved data could not be read; a copy was kept.' : 'This device is refusing to save. Export a backup.'}</span>
        <button onClick={() => go({ name: 'progress' })} className="ml-auto min-h-9 rounded-full border border-line px-4">Details</button>
      </div>
    )
  return null
}
