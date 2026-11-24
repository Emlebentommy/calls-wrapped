import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Gallery } from './components/Gallery'
import { ImportScreen } from './components/ImportScreen'
import { Landing } from './components/Landing'
import { Setup } from './components/Setup'
import { ShareSheet } from './components/ShareSheet'
import { Story } from './components/Story'
import { generateDemoRecords } from './lib/demo'
import { fmt } from './lib/format'
import { importFiles } from './lib/parsers'
import { buildSlides } from './lib/slides'
import { availableYears, computeStats, defaultYear } from './lib/stats'
import { clearAll, defaultPrefs, loadDataset, loadPrefs, saveDataset, savePrefs, type Prefs } from './lib/storage'
import { webShareBackend } from './lib/share/backend'
import { loadSqlJs } from './lib/sqlLoader'
import type { Dataset } from './lib/types'

type Screen = 'landing' | 'import' | 'setup'
interface View {
  screen: Screen
  story?: boolean
}

function readView(state: unknown): View {
  const v = state as View | null
  return v && typeof v === 'object' && 'screen' in v ? v : { screen: 'landing' }
}

export default function App() {
  const [view, setView] = useState<View>({ screen: 'landing' })
  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [hasSaved, setHasSaved] = useState(false)
  const [warnings, setWarnings] = useState<string[]>([])
  const [year, setYear] = useState<number>(() => new Date().getFullYear())
  const [prefs, setPrefsState] = useState<Prefs>(defaultPrefs)
  const [shareIndex, setShareIndex] = useState<number | null>(null)
  const [gallery, setGallery] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const go = useCallback((next: View, replace = false) => {
    try {
      if (replace) history.replaceState(next, '')
      else history.pushState(next, '')
    } catch {
      /* z. B. in eingebetteten Vorschauen */
    }
    setView(next)
  }, [])

  const toastTimer = useRef(0)
  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 3400)
  }, [])

  const startDemo = useCallback(
    (replace = false) => {
      const records = generateDemoRecords()
      setDataset({ records, sources: ['Demo-Daten'], importedAt: Date.now(), isDemo: true })
      setWarnings([])
      setYear(defaultYear(availableYears(records)) ?? new Date().getFullYear())
      setPrefsState(defaultPrefs())
      go({ screen: 'setup', story: true }, replace)
    },
    [go],
  )

  // Gespeicherte Daten laden & Browser-Zurück unterstützen
  useEffect(() => {
    try {
      history.replaceState({ screen: 'landing' }, '')
    } catch {
      /* ignorieren */
    }
    const onPop = (e: PopStateEvent) => {
      setShareIndex(null)
      setGallery(false)
      setView(readView(e.state))
    }
    window.addEventListener('popstate', onPop)
    // Demo auf calls-wrapped.de/demo: sofort die Story, ohne gespeicherte Daten anzufassen
    if (__SITE_DEMO__) {
      void Promise.resolve().then(() => startDemo(true))
      return () => window.removeEventListener('popstate', onPop)
    }
    void (async () => {
      const [saved, p] = await Promise.all([loadDataset(), loadPrefs()])
      if (saved && saved.records.length) {
        setHasSaved(true)
        setDataset((d) => d ?? saved)
        setPrefsState(p)
        setYear(defaultYear(availableYears(saved.records)) ?? new Date().getFullYear())
      }
      if (/demo/.test(location.hash)) startDemo()
    })()
    return () => window.removeEventListener('popstate', onPop)
  }, [startDemo])

  useEffect(() => {
    document.body.style.overflow = view.story ? 'hidden' : ''
  }, [view.story])

  const setPrefs = (p: Prefs) => {
    setPrefsState(p)
    if (!dataset?.isDemo) void savePrefs(p)
  }

  const stats = useMemo(
    () => (dataset ? computeStats(dataset.records, { year, renames: prefs.renames, hidden: prefs.hidden }) : null),
    [dataset, year, prefs.renames, prefs.hidden],
  )
  const slides = useMemo(() => (stats ? buildSlides(stats) : []), [stats])

  const onFiles = async (files: File[]) => {
    const inputs = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))
    const summary = await importFiles(inputs, loadSqlJs)
    const ds: Dataset = { records: summary.records, sources: summary.sources, importedAt: Date.now(), isDemo: false }
    const info: string[] = []
    if (summary.duplicatesRemoved > 0) info.push(`${fmt(summary.duplicatesRemoved)} doppelte Einträge wurden zusammengeführt.`)
    if (summary.namesFromContacts > 0) info.push(`${fmt(summary.namesFromContacts)} Anrufe haben über deine Kontakte einen Namen bekommen.`)
    setDataset(ds)
    setWarnings([...summary.warnings, ...info])
    setYear(defaultYear(availableYears(ds.records)) ?? new Date().getFullYear())
    const p = await loadPrefs()
    setPrefsState(p)
    await saveDataset(ds)
    setHasSaved(true)
    go({ screen: 'setup' })
    return summary
  }

  const clear = async () => {
    await clearAll()
    setDataset(null)
    setHasSaved(false)
    setPrefsState(defaultPrefs())
    go({ screen: 'landing' }, true)
    toast('Alle Daten wurden von diesem Gerät gelöscht.')
  }

  /** Zurück zur Startseite – in der Website-Demo ist das calls-wrapped.de */
  const goHome = useCallback(() => {
    if (__SITE_DEMO__) {
      window.location.href = '/'
      return
    }
    setShareIndex(null)
    setGallery(false)
    go({ screen: 'landing' })
  }, [go])

  const closeStory = useCallback(() => {
    if (__SITE_DEMO__) return goHome()
    setShareIndex(null)
    setGallery(false)
    go({ screen: 'setup', story: false }, true)
  }, [go, goHome])

  return (
    <MotionConfig reducedMotion="user">
      {view.screen === 'landing' && (
        <Landing
          hasSaved={hasSaved && !!dataset && !dataset.isDemo}
          onContinue={() => go({ screen: 'setup' })}
          onImport={() => go({ screen: 'import' })}
          onDemo={() => startDemo()}
        />
      )}
      {view.screen === 'import' && <ImportScreen onBack={() => go({ screen: 'landing' })} onFiles={onFiles} onDemo={() => startDemo()} />}
      {view.screen === 'setup' && dataset && (
        <Setup
          dataset={dataset}
          warnings={warnings}
          year={year}
          onYear={setYear}
          prefs={prefs}
          onPrefs={setPrefs}
          onStart={() => go({ screen: 'setup', story: true })}
          onBack={() => go({ screen: 'landing' })}
          onImport={() => go({ screen: 'import' })}
          onClear={clear}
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
          onHome={goHome}
          endAction={__SITE_DEMO__ ? 'home' : 'replay'}
        />
      )}

      {gallery && stats && (
        <Gallery
          stats={stats}
          slides={slides}
          backend={webShareBackend}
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
          backend={webShareBackend}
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
