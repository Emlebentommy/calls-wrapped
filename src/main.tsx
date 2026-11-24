import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { loadFonts } from './lib/fonts'
import { initHostDownloads } from './lib/share/share'
import './styles/global.css'

void loadFonts()
void initHostDownloads()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

// Offline-Unterstützung (nur in der normalen, gehosteten Version)
if (import.meta.env.PROD && !__SINGLE_FILE__ && 'serviceWorker' in navigator && location.protocol === 'https:' && window.top === window.self) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
