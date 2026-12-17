import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { StoreProvider } from './state/store'
import { GlossaryProvider } from './state/glossary'
import { registerServiceWorker, requestPersistentStorage } from './lib/pwa'
import { ErrorBoundary } from './components/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <StoreProvider>
        <GlossaryProvider>
          <App />
        </GlossaryProvider>
      </StoreProvider>
    </ErrorBoundary>
  </StrictMode>,
)

registerServiceWorker()
requestPersistentStorage()
