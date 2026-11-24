import { App as CapApp } from '@capacitor/app'
import { Capacitor, type PermissionState } from '@capacitor/core'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Gallery } from './components/Gallery'
import { NativeHome } from './components/NativeHome'
import { Setup } from './components/Setup'
import { ShareSheet } from './components/ShareSheet'
import { Story } from './components/Story'
import { generateDemoRecords } from './lib/demo'
import { webShareBackend, type ShareBackend } from './lib/share/backend'
import { buildSlides } from './lib/slides'
import { computeStats } from './lib/stats'
import { defaultPrefs, loadPrefs, savePrefs, type Prefs } from './lib/storage'
import type { Dataset } from './lib/types'
import { CallsWrapped } from './native/plugin'
import { defaultNativeYear, nativeToRecord, yearRange } from './native/records'
import { createNativeShareBackend } from './native/shareNative'

const SITE = 'https://calls-wrapped.de'

type Screen = 'home' | 'setup'
interface View {
  screen: Screen
  story?: boolean
}

interface YearOption {
  year: number
  calls: number | null
}

function readView(state: unknown): View {
  const v = state as View | null
  return v && typeof v === 'object' && 'screen' in v ? v : { screen: 'home' }
}

/**
 * Die Android-App: liest den Anrufverlauf des gewählten Jahres direkt über das
 * native Plugin (nach Freigabe) – ohne Export und ohne andere Apps.
 */
export default function NativeApp() {
  const [view, setView] = useState<View>({ screen: 'home' })
  const [permission, setPermission] = useState<PermissionState | 'unknown'>('unknown')
  const [year, setYear] = useState(() => defaultNativeYear())
  const [yearOptions, setYearOptions] = useState<YearOption[]>([])
  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [prefs, setPrefsState] = useState<Prefs>(defaultPrefs)
  const [backend, setBackend] = useState<ShareBackend>(webShareBackend)
  const [shareIndex, setShareIndex] = useState<number | null>(null)
  const [gallery, setGallery] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const toastTimer = useRef(0)
  const overlays = useRef({ share: false, gallery: false })
  useEffect(() => {
    overlays.current = { share: shareIndex !== null, gallery }
  }, [shareIndex, gallery])

  const go = useCallback((next: View, replace = false) => {
    try {
      if (replace) history.replaceState(next, '')
      else history.pushState(next, '')
    } catch {
      /* ignorieren */
    }
    setView(next)
  }, [])

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 3400)
  }, [])

  /** Liest genau ein Kalenderjahr aus dem Anrufverlauf. */
  const loadYear = useCallback(async (y: number) => {
    setLoading(true)
    setError(null)
    try {
      const { calls } = await CallsWrapped.getCalls(yearRange(y))
      const records = calls.map(nativeToRecord).sort((a, b) => a.timestamp - b.timestamp)
      setDataset({ records, sources: ['Anrufverlauf'], importedAt: Date.now(), isDemo: false })
      setYear(y)
      return records.length
    } catch (e) {
      setError((e as Error).message || 'Der Anrufverlauf konnte nicht gelesen werden.')
      throw e
    } finally {
      setLoading(false)
    }
  }, [])

  /** Zählt Anrufe des laufenden und des letzten Jahres (ohne Inhalte zu lesen). */
  const loadYearOptions = useCallback(async (): Promise<YearOption[]> => {
    const current = new Date().getFullYear()
    const years = [current, current - 1]
    const counts = await Promise.all(
      years.map((y) =>
        CallsWrapped.countCalls(yearRange(y))
          .then((r) => r.count)
          .catch(() => null),
      ),
    )
    const options = years.map((y, i) => ({ year: y, calls: counts[i] })).filter((o, i) => i === 0 || (o.calls ?? 0) > 0)
    setYearOptions(options)
    return options
  }, [])

  /** Nach der Freigabe: Jahr wählen, laden und zur Übersicht. */
  const openWrapped = useCallback(async () => {
    const options = await loadYearOptions()
    let y = defaultNativeYear()
    const preferred = options.find((o) => o.year === y)
    if (!preferred || preferred.calls === 0) y = options.find((o) => (o.calls ?? 0) > 0)?.year ?? y
    await loadYear(y)
    go({ screen: 'setup' }, true)
  }, [go, loadYear, loadYearOptions])

  // Start: Berechtigung prüfen, gespeicherte Einstellungen laden, Teilen vorbereiten
  useEffect(() => {
    try {
      history.replaceState({ screen: 'home' }, '')
    } catch {
      /* ignorieren */
    }
    const onPop = (e: PopStateEvent) => {
      setShareIndex(null)
      setGallery(false)
      setView(readView(e.state))
    }
    window.addEventListener('popstate', onPop)
    void loadPrefs().then(setPrefsState)
    void createNativeShareBackend().then(setBackend)
    void (async () => {
      try {
        const { callLog } = await CallsWrapped.checkPermissions()
        setPermission(callLog)
        if (callLog === 'granted') await openWrapped()
      } catch {
        setPermission('prompt')
      }
    })()
    return () => window.removeEventListener('popstate', onPop)
  }, [openWrapped])

  // Android-Zurück-Taste: erst Overlays schließen, dann zurück, sonst App verlassen
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (overlays.current.share) return setShareIndex(null)
      if (overlays.current.gallery) return setGallery(false)
      if (canGoBack) history.back()
      else void CapApp.exitApp()
    })
    return () => {
      void handle.then((h) => h.remove())
    }
  }, [])

  const grant = async () => {
    setError(null)
    if (permission === 'granted') {
      if (dataset && !dataset.isDemo) go({ screen: 'setup' })
      else await openWrapped().catch(() => {})
      return
    }
    setLoading(true)
    try {
      const { callLog } = await CallsWrapped.requestPermissions({ permissions: ['callLog'] })
      setPermission(callLog)
      if (callLog === 'granted') await openWrapped()
      else if (callLog !== 'denied') setError('Ohne Zugriff auf den Anrufverlauf kann kein Wrapped erstellt werden.')
    } catch (e) {
      setError((e as Error).message || 'Die Berechtigung konnte nicht angefragt werden.')
    } finally {
      setLoading(false)
    }
  }

  const startDemo = () => {
    const records = generateDemoRecords()
    const current = new Date().getFullYear()
    setDataset({ records, sources: ['Demo-Daten'], importedAt: Date.now(), isDemo: true })
    setYearOptions([current, current - 1].map((y) => ({ year: y, calls: null })))
    setYear(defaultNativeYear())
    go({ screen: 'setup', story: true })
  }

  const changeYear = (y: number) => {
    if (dataset?.isDemo) return setYear(y)
    void loadYear(y).catch(() => {})
  }

  const setPrefs = (p: Prefs) => {
    setPrefsState(p)
    if (!dataset?.isDemo) void savePrefs(p)
  }

  const openSite = (path: string) => void CallsWrapped.openUrl({ url: `${SITE}${path}` }).catch(() => toast(`Mehr unter ${SITE}${path}`))

  const stats = useMemo(
    () => (dataset ? computeStats(dataset.records, { year, renames: prefs.renames, hidden: prefs.hidden }) : null),
    [dataset, year, prefs.renames, prefs.hidden],
  )
  const slides = useMemo(() => (stats ? buildSlides(stats) : []), [stats])

  const closeStory = useCallback(() => {
    setShareIndex(null)
    setGallery(false)
    go({ screen: 'setup', story: false }, true)
  }, [go])

  return (
    <MotionConfig reducedMotion="user">
      {view.screen === 'home' && (
        <NativeHome
          year={defaultNativeYear()}
          permission={permission}
          busy={loading}
          error={error}
          onGrant={grant}
          onOpenSettings={() => void CallsWrapped.openSettings()}
          onDemo={startDemo}
          onPrivacy={() => openSite('/datenschutz/')}
          onImprint={() => openSite('/impressum/')}
        />
      )}
      {view.screen === 'setup' && dataset && (
        <Setup
          dataset={dataset}
          warnings={error ? [error] : []}
          year={year}
          onYear={changeYear}
          yearOptions={yearOptions}
          loading={loading}
          prefs={prefs}
          onPrefs={setPrefs}
          onStart={() => go({ screen: 'setup', story: true })}
          onBack={() => go({ screen: 'home' })}
          onPrivacy={() => openSite('/datenschutz/')}
        />
      )}

      {view.story && stats && slides.length > 0 && (
        <Story
          key={`${year}-${dataset?.importedAt}`}
          stats={stats}
          slides={slides}
          externalPause={shareIndex !== null || gallery}
          onClose={closeStory}
          onShare={(i) => setShareIndex(i)}
          onGallery={() => setGallery(true)}
          onHome={() => {
            setShareIndex(null)
            setGallery(false)
            go({ screen: 'home' })
          }}
        />
      )}

      {gallery && stats && (
        <Gallery
          stats={stats}
          slides={slides}
          backend={backend}
          anonymize={prefs.anonymize}
          onPick={(i) => {
            setGallery(false)
            setShareIndex(i)
          }}
          onClose={() => setGallery(false)}
          toast={toast}
        />
      )}
      {shareIndex !== null && stats && slides[shareIndex] && (
        <ShareSheet
          stats={stats}
          slide={slides[shareIndex]}
          backend={backend}
          anonymize={prefs.anonymize}
          onAnonymize={(anonymize) => setPrefs({ ...prefs, anonymize })}
          onClose={() => setShareIndex(null)}
          toast={toast}
        />
      )}

      <AnimatePresence>
        {toastMsg && (
          <motion.div
            key={toastMsg}
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 20, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 20, x: '-50%' }}
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  )
}
