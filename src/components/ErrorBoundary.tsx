import { Component, type ReactNode } from 'react'
import { rawStorageDump } from '../state/persist'

/**
 * Last line of defence: if any screen throws while rendering, show a recovery page
 * instead of a blank screen. Stored data is never touched here; the user can copy a
 * full raw dump of everything QuantScroll keeps in this browser.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null; copied: string }> {
  state = { error: null as Error | null, copied: '' }
  static getDerivedStateFromError(error: Error) {
    return { error, copied: '' }
  }
  render() {
    const { error, copied } = this.state
    if (!error) return this.props.children
    const dump = rawStorageDump()
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(dump)
        this.setState({ copied: 'Copied. Paste it somewhere safe, then reload.' })
      } catch {
        this.setState({ copied: 'Copy blocked: select the text below and copy it.' })
      }
    }
    return (
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '32px 20px', font: '16px/1.5 system-ui', color: '#e8ebef' }}>
        <h1 style={{ fontSize: 28, margin: '0 0 8px' }}>Something went wrong</h1>
        <p style={{ color: '#a0a9b4' }}>QuantScroll hit an error and stopped this screen. Your saved progress and comments have not been changed.</p>
        <p style={{ color: '#a0a9b4', fontFamily: 'monospace', fontSize: 13 }}>{String(error.message || error)}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '16px 0' }}>
          <button onClick={() => { location.hash = '#feed'; location.reload() }} style={btn('#35c3a5', '#062a23')}>Reload the app</button>
          <button onClick={copy} style={btn('#1d222a', '#e8ebef')}>Copy a backup of my data</button>
        </div>
        {copied && <p style={{ color: '#35c3a5' }}>{copied}</p>}
        <textarea readOnly value={dump} rows={8} style={{ width: '100%', background: '#0f1216', color: '#e8ebef', border: '1px solid #2a313b', borderRadius: 12, padding: 12, fontFamily: 'monospace', fontSize: 12 }} />
      </div>
    )
  }
}

const btn = (bg: string, fg: string) => ({ minHeight: 44, padding: '0 18px', borderRadius: 999, border: '1px solid #2a313b', background: bg, color: fg, fontWeight: 600, font: 'inherit' })
