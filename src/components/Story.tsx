import confettiLib from 'canvas-confetti'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SlideDef } from '../lib/slides'
import { sfx } from '../lib/sound'
import type { WrappedStats } from '../lib/stats'
import { ChevronLeft, ChevronRight, CloseIcon, PauseIcon, PhoneIcon, PlayIcon, ShareIcon, SoundOffIcon, SoundOnIcon } from './icons'
import { SLIDE_COMPONENTS } from './slides/Slides'
import { SoundContext, useSoundMuted } from './sound'

interface Props {
  stats: WrappedStats
  slides: SlideDef[]
  /** Story anhalten (z. B. während das Teilen-Menü offen ist) */
  externalPause: boolean
  onClose: () => void
  onShare: (index: number) => void
  onGallery: () => void
  /** Logo antippen → Startseite */
  onHome?: () => void
  /** Letzte Slide: „Nochmal“ oder „Zur Startseite“ */
  endAction?: 'replay' | 'home'
}

const variants = {
  enter: (dir: number) => ({ opacity: 0, scale: 1.05, x: dir >= 0 ? '6%' : '-6%' }),
  center: { opacity: 1, scale: 1, x: '0%' },
  exit: (dir: number) => ({ opacity: 0, scale: 0.96, x: dir >= 0 ? '-6%' : '6%' }),
}

export function Story({ stats, slides, externalPause, onClose, onShare, onGallery, onHome, endAction = 'replay' }: Props) {
  const [index, setIndex] = useState(0)
  const [dir, setDir] = useState(1)
  const [holding, setHolding] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [run, setRun] = useState(0)
  const barRefs = useRef<(HTMLElement | null)[]>([])
  const frameRef = useRef<HTMLDivElement>(null)
  const confettiRef = useRef<HTMLCanvasElement>(null)
  const fireRef = useRef<confettiLib.CreateTypes | null>(null)
  const paused = holding || userPaused || externalPause || hidden
  const pausedRef = useRef(paused)
  useEffect(() => {
    pausedRef.current = paused
    // Pausiert = stumm (die Animationen laufen weiter, die Töne bleiben im Takt)
    sfx.setPaused(paused)
  }, [paused])
  const [muted, setMuted] = useSoundMuted()

  // Slide-Wechsel: Töne der alten Slide ausblenden, „Whoosh“ für die neue
  const firstSlide = useRef(true)
  useEffect(() => {
    if (firstSlide.current) {
      firstSlide.current = false
      return
    }
    sfx.stopAll()
    sfx.play('whoosh')
  }, [index, run])
  useEffect(() => () => sfx.stopAll(), [])

  const slide = slides[index]

  const go = useCallback(
    (to: number) => {
      setIndex((cur) => {
        const next = Math.max(0, Math.min(slides.length - 1, to))
        setDir(next >= cur ? 1 : -1)
        if (next === cur) setRun((r) => r + 1)
        return next
      })
    },
    [slides.length],
  )
  const next = useCallback(() => {
    if (index < slides.length - 1) go(index + 1)
  }, [go, index, slides.length])
  const prev = useCallback(() => go(index - 1), [go, index])

  // Fortschrittsbalken & automatisches Weiterblättern
  useEffect(() => {
    barRefs.current.forEach((el, i) => {
      if (el) el.style.transform = `scaleX(${i < index ? 1 : 0})`
    })
    if (!slide.duration) {
      const el = barRefs.current[index]
      if (el) el.style.transform = 'scaleX(1)'
      return
    }
    let elapsed = 0
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const dt = Math.min(100, now - last)
      last = now
      if (!pausedRef.current) elapsed += dt
      const p = Math.min(1, elapsed / slide.duration)
      const el = barRefs.current[index]
      if (el) el.style.transform = `scaleX(${p})`
      if (p >= 1) {
        next()
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [index, run, slide.duration, next])

  // Tab im Hintergrund → pausieren
  useEffect(() => {
    const onVis = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Tastatur
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (externalPause) return
      sfx.unlock()
      if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === ' ') {
        e.preventDefault()
        setUserPaused((p) => !p)
      } else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, prev, onClose, externalPause])

  // Konfetti nur innerhalb des Story-Rahmens
  useEffect(() => {
    if (!confettiRef.current) return
    fireRef.current = confettiLib.create(confettiRef.current, { resize: true, useWorker: false })
    return () => {
      fireRef.current?.reset()
      fireRef.current = null
    }
  }, [])
  const confetti = useCallback((colors: string[]) => {
    const fire = fireRef.current
    if (!fire) return
    const base = { colors, scalar: 1.1, ticks: 220, disableForReducedMotion: true }
    void fire({ ...base, particleCount: 90, spread: 75, startVelocity: 42, origin: { x: 0.5, y: 0.55 } })
    void fire({ ...base, particleCount: 45, angle: 60, spread: 60, origin: { x: 0, y: 0.75 } })
    void fire({ ...base, particleCount: 45, angle: 120, spread: 60, origin: { x: 1, y: 0.75 } })
  }, [])

  // Tippen links/rechts, gedrückt halten = Pause
  const press = useRef<{ t: number; timer: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    sfx.unlock()
    const timer = window.setTimeout(() => setHolding(true), 220)
    press.current = { t: performance.now(), timer }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current
    press.current = null
    if (!p) return
    clearTimeout(p.timer)
    if (holding || performance.now() - p.t > 220) {
      setHolding(false)
      return
    }
    const rect = frameRef.current!.getBoundingClientRect()
    if (e.clientX - rect.left < rect.width * 0.3) prev()
    else next()
  }
  const onPointerCancel = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
    setHolding(false)
  }

  const Comp = SLIDE_COMPONENTS[slide.kind]

  return (
    <div className="story-overlay" role="dialog" aria-label="Dein Calls Wrapped">
      <div className="story-backdrop" style={{ background: `radial-gradient(circle at 30% 30%, ${slide.theme.bg}, ${slide.theme.bg2} 60%, #05030c)` }} />
      <button className="icon-btn story-nav-desktop" style={{ left: 'max(16px, calc(50% - min(100dvh - 48px, 920px) * 0.28 - 90px))' }} onClick={prev} aria-label="Zurück">
        <ChevronLeft />
      </button>
      <button className="icon-btn story-nav-desktop" style={{ right: 'max(16px, calc(50% - min(100dvh - 48px, 920px) * 0.28 - 90px))' }} onClick={next} aria-label="Weiter">
        <ChevronRight />
      </button>
      <div className="story-frame" ref={frameRef}>
        <SoundContext.Provider value>
          <AnimatePresence initial={false} custom={dir}>
            <motion.div
              key={`${index}-${run}`}
              custom={dir}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              style={{ position: 'absolute', inset: 0, zIndex: 11, pointerEvents: 'none' }}
            >
              <Comp
                stats={stats}
                slide={slide}
                confetti={confetti}
                onShare={() => onShare(index)}
                onGallery={onGallery}
                onReplay={() => go(0)}
                onHome={onHome}
                endAction={endAction}
              />
            </motion.div>
          </AnimatePresence>
        </SoundContext.Provider>

        <canvas ref={confettiRef} className="confetti-canvas" />

        <div
          className="story-tap"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={onPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div aria-hidden />
          <div aria-hidden />
        </div>

        <div className="story-progress" aria-hidden>
          {slides.map((s, i) => (
            <div key={s.kind}>
              <i ref={(el) => void (barRefs.current[i] = el)} />
            </div>
          ))}
        </div>

        <div className="story-top">
          {onHome ? (
            <button className="brand" style={{ color: slide.theme.fg }} onClick={onHome} aria-label="Calls Wrapped – zur Startseite">
              <span className="brand-mark">
                <PhoneIcon />
              </span>
              Calls Wrapped
            </button>
          ) : (
            <span className="brand" style={{ color: slide.theme.fg }}>
              <span className="brand-mark">
                <PhoneIcon />
              </span>
              Calls Wrapped
            </span>
          )}
          <div className="actions">
            <button
              className="icon-btn"
              style={{ color: '#fff' }}
              onClick={() => setMuted(!muted)}
              aria-label={muted ? 'Ton einschalten' : 'Ton ausschalten'}
              aria-pressed={!muted}
            >
              {muted ? <SoundOffIcon /> : <SoundOnIcon />}
            </button>
            <button
              className="icon-btn"
              style={{ color: '#fff' }}
              onClick={() => setUserPaused((p) => !p)}
              aria-label={userPaused ? 'Fortsetzen' : 'Pausieren'}
            >
              {userPaused ? <PlayIcon /> : <PauseIcon />}
            </button>
            <button className="icon-btn" style={{ color: '#fff' }} onClick={onClose} aria-label="Schließen">
              <CloseIcon />
            </button>
          </div>
        </div>

        {holding && (
          <div className="story-paused">
            <span>Pausiert</span>
          </div>
        )}

        {slide.kind !== 'summary' && (
          <motion.button
            key={`share-${index}`}
            className="share-pill"
            style={{ ['--fg' as string]: slide.theme.fg, ['--bg' as string]: slide.theme.bg }}
            onClick={() => onShare(index)}
            initial={{ opacity: 0, y: 16, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            transition={{ delay: 0.8, duration: 0.4 }}
          >
            <ShareIcon /> Teilen
          </motion.button>
        )}
      </div>
    </div>
  )
}
