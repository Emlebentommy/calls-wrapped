import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from './components/ErrorBoundary'
import { loadFonts } from './lib/fonts'
import { initHostDownloads } from './lib/share/share'
import './styles/global.css'

// Android-App und Web-App teilen sich alles außer dem Einstieg
const Root = __NATIVE__ ? lazy(() => import('./NativeApp')) : lazy(() => import('./App'))

void loadFonts()
void initHostDownloads()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={null}>
        <Root />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
)

// Offline-Unterstützung (nur in der normalen, gehosteten Web-Version)
if (import.meta.env.PROD && !__SINGLE_FILE__ && !__NATIVE__ && !__SITE_DEMO__ && 'serviceWorker' in navigator && location.protocol === 'https:' && window.top === window.self) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
