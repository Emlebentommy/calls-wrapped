import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { generateDemoRecords } from '../lib/demo'
import { buildSlides, type SlideDef } from '../lib/slides'
import { computeStats, defaultYear, availableYears, type WrappedStats } from '../lib/stats'
import { LockIcon, PhoneIcon, PlayIcon, UploadIcon } from './icons'
import { Reveal } from './motion'
import { SLIDE_COMPONENTS } from './slides/Slides'

interface Props {
  hasSaved: boolean
  onContinue: () => void
  onImport: () => void
  onDemo: () => void
}

const PREVIEW_KINDS = ['minutes', 'topList', 'longestCall', 'clock', 'personality'] as const

let previewCache: { stats: WrappedStats; slides: SlideDef[] } | null = null
function previewData() {
  if (!previewCache) {
    const now = new Date()
    const records = generateDemoRecords(now)
    const year = defaultYear(availableYears(records), now) ?? now.getFullYear()
    const stats = computeStats(records, { year, now })
    const slides = buildSlides(stats).filter((s) => (PREVIEW_KINDS as readonly string[]).includes(s.kind))
    previewCache = { stats, slides }
  }
  return previewCache
}

/** Laufende Mini-Vorschau der Story im Handy-Rahmen. */
function PreviewPhone() {
  const { stats, slides } = useMemo(() => previewData(), [])
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % slides.length), 4800)
    return () => clearInterval(t)
  }, [slides.length])
  const slide = slides[i]
  const Comp = SLIDE_COMPONENTS[slide.kind]
  return (
    <motion.div
      className="preview-phone"
      initial={{ opacity: 0, y: 40, rotate: 4 }}
      animate={{ opacity: 1, y: 0, rotate: 2 }}
      transition={{ duration: 1, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden
    >
      <div className="preview-screen">
        <AnimatePresence initial={false}>
          <motion.div
            key={i}
            style={{ position: 'absolute', inset: 0 }}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.5 }}
          >
            <Comp stats={stats} slide={slide} confetti={() => {}} onShare={() => {}} onGallery={() => {}} onReplay={() => {}} />
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

export function Landing({ hasSaved, onContinue, onImport, onDemo }: Props) {
  const [year] = useState(() => new Date().getFullYear())
  return (
    <div className="page">
      <div className="page-bg">
        <div className="blob" style={{ width: 420, height: 420, background: '#ff5fd2', right: -120, top: 120, animation: 'd-blob 16s ease-in-out infinite alternate' }} />
        <div className="blob" style={{ width: 360, height: 360, background: '#d6ff3b', left: -160, bottom: -80, opacity: 0.25, animation: 'd-blob 18s ease-in-out infinite alternate-reverse' }} />
      </div>
      <div className="page-inner">
        <header className="topbar">
          <span className="brand">
            <span className="brand-mark">
              <PhoneIcon />
            </span>
            Calls Wrapped
          </span>
          <button className="btn btn-ghost btn-small" onClick={onDemo}>
            Demo
          </button>
        </header>

        <section className="hero">
          <div>
            <Reveal delay={0.05}>
              <span className="eyebrow">Dein Jahresrückblick {year}</span>
            </Reveal>
            <h1 className="hero-title">
              <Reveal as="span" delay={0.12}>
                Calls{' '}
              </Reveal>
              <Reveal as="span" delay={0.22} className="accent">
                Wrapped
              </Reveal>
            </h1>
            <Reveal as="p" className="hero-lead" delay={0.35}>
              Mit wem hast du am häufigsten telefoniert? Mit wem am längsten? Und wer hält den Rekord fürs längste Gespräch?
              Calls Wrapped macht aus deiner Anrufliste eine animierte Story – zum Anschauen und Teilen.
            </Reveal>
            <Reveal delay={0.5}>
              <div className="hero-ctas">
                {hasSaved ? (
                  <>
                    <button className="btn btn-primary" onClick={onContinue}>
                      <PlayIcon width={18} /> Weiter zu deinem Wrapped
                    </button>
                    <button className="btn btn-ghost" onClick={onImport}>
                      <UploadIcon width={18} /> Neue Datei laden
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-primary" onClick={onImport}>
                      <UploadIcon width={18} /> Anrufliste laden
                    </button>
                    <button className="btn btn-ghost" onClick={onDemo}>
                      <PlayIcon width={18} /> Demo ansehen
                    </button>
                  </>
                )}
              </div>
            </Reveal>
            <Reveal delay={0.65}>
              <p className="trust">
                <LockIcon />
                100 % privat: Deine Anrufliste wird nur auf deinem Gerät ausgewertet und nirgendwohin hochgeladen.
              </p>
            </Reveal>
          </div>
          <PreviewPhone />
        </section>

        <section className="steps" aria-label="So funktioniert’s">
          {[
            ['Anrufliste exportieren', 'Android: mit der App „SMS Backup & Restore“. iPhone: über deinen Mac oder ein Backup-Tool. Wir zeigen dir Schritt für Schritt, wie es geht.'],
            ['Datei laden', 'Einfach auswählen oder hineinziehen – XML, CSV, JSON oder die iPhone-Datenbank. Mehrere Dateien auf einmal? Kein Problem.'],
            ['Anschauen & teilen', 'Tippe dich durch dein Jahr und teile die Grafiken direkt in deiner Instagram-Story, bei WhatsApp, TikTok & Co.'],
          ].map(([title, text], i) => (
            <Reveal key={title} delay={0.2 + i * 0.1} className="card step">
              <div className="step-num">0{i + 1}</div>
              <h3>{title}</h3>
              <p>{text}</p>
            </Reveal>
          ))}
        </section>

        <p className="footer-note">
          Calls Wrapped ist ein privates Open-Source-Projekt und steht in keiner Verbindung zu Spotify, Apple, Google oder den
          genannten Apps. Die Demo verwendet frei erfundene Daten.
        </p>
      </div>
    </div>
  )
}
