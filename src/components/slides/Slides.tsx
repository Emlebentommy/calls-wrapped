import { animate, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { SlideDef } from '../../lib/slides'
import type { ContactStats, WrappedStats } from '../../lib/stats'
import { continuousTime, minuteComparisons } from '../../lib/funfacts'
import {
  dayKeyToTs,
  fmt,
  formatClock,
  formatDate,
  formatDateWithWeekday,
  formatDuration,
  formatPercent,
  formatTime,
  MONTHS,
  MONTHS_SHORT,
  WEEKDAYS,
} from '../../lib/format'
import { Avatar, avatarGradient } from '../Avatar'
import { Decor } from '../Decor'
import { GridIcon, HomeIcon, PhoneIcon, ReplayIcon, ShareIcon } from '../icons'
import { CountUp, Pop, Reveal, WordReveal, ease, useDelayed } from '../motion'
import { useSfx, useSfxPlayer, type SfxCue } from '../sound'
import { pentatonic } from '../../lib/sound'

export interface SlideProps {
  stats: WrappedStats
  slide: SlideDef
  confetti: (colors: string[]) => void
  onShare: () => void
  onGallery: () => void
  onReplay: () => void
  onHome?: () => void
  endAction?: 'replay' | 'home'
}

// ---------------------------------------------------------------------------
// Grundgerüst
// ---------------------------------------------------------------------------

function Shell({ slide, center, children, className }: { slide: SlideDef; center?: boolean; children: ReactNode; className?: string }) {
  const t = slide.theme
  const vars = {
    '--bg': t.bg,
    '--bg2': t.bg2,
    '--fg': t.fg,
    '--accent': t.accent,
    '--accent2': t.accent2,
    '--on-accent': t.onAccent,
  } as CSSProperties
  return (
    <div className={`slide slide-${slide.kind}`} style={vars}>
      <div className="slide-bg" style={{ background: `linear-gradient(160deg, ${t.bg} 0%, ${t.bg2} 100%)` }} />
      <Decor kind={slide.decor} theme={t} />
      <div className="slide-grain" />
      <div className={`slide-content ${center ? 'center' : ''} ${className ?? ''}`}>{children}</div>
    </div>
  )
}

/** Schriftgröße so wählen, dass große Zahlen/Namen in eine Zeile passen. */
function fit(text: string, maxU: number, widthU = 84, perChar = 0.8): CSSProperties {
  let units = 0
  for (const ch of text) units += /[.,:'’ ]/.test(ch) ? 0.36 : /[A-ZÄÖÜMW]/.test(ch) ? perChar * 1.12 : perChar
  const size = Math.min(maxU, widthU / Math.max(units, 1))
  return { fontSize: `calc(var(--u) * ${size.toFixed(2)})` }
}

const Kicker = ({ children, delay = 0.1 }: { children: ReactNode; delay?: number }) => (
  <Reveal className="s-kicker" delay={delay} y={14}>
    {children}
  </Reveal>
)

function useConfettiAt(confetti: (c: string[]) => void, colors: string[], ms: number, enabled = true) {
  const reduce = useReducedMotion()
  useEffect(() => {
    if (!enabled || reduce) return
    const t = setTimeout(() => confetti(colors), ms)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, reduce])
}

// ---------------------------------------------------------------------------
// Slides
// ---------------------------------------------------------------------------

function IntroSlide({ stats, slide }: SlideProps) {
  const year = stats.year === null ? 'Alle Jahre' : String(stats.year)
  useSfx([
    [0.12, 'ring'],
    [0.45, 'swish'],
    [1.0, 'thump'],
    [1.05, 'sparkle', { duration: 0.6 }],
    [1.7, 'swish', { gain: 0.6, pitch: 0.8 }],
  ])
  return (
    <Shell slide={slide} center>
      <Pop delay={0.1} className="ringer">
        <span className="ringer-wave" />
        <span className="ringer-wave" style={{ animationDelay: '0.6s' }} />
        <span className="ringer-wave" style={{ animationDelay: '1.2s' }} />
        <span className="ringer-core">
          <PhoneIcon />
        </span>
      </Pop>
      <WordReveal text="Dein Jahr am Telefon" className="s-title" delay={0.45} />
      <Reveal delay={1.0}>
        <div className="s-hero" style={fit(year, 30)}>
          {year}
        </div>
      </Reveal>
      <Reveal delay={1.7} className="s-text s-muted" as="p">
        Wer, wie oft, wie lange – tippe dich durch deine Highlights.
      </Reveal>
    </Shell>
  )
}

function FirstCallSlide({ stats, slide }: SlideProps) {
  const f = stats.firstCall!
  const d = new Date(f.record.timestamp)
  const newYear = d.getMonth() === 0 && d.getDate() === 1 && d.getHours() < 3
  const outgoing = f.record.direction === 'outgoing'
  useSfx([
    [0.3, 'swish'],
    [0.75, 'ding'],
    [1.6, 'notify'],
  ])
  return (
    <Shell slide={slide}>
      <Kicker>{stats.year === null ? 'Dein allererster Anruf' : `Dein erster Anruf ${stats.year}`}</Kicker>
      <WordReveal text="Alles begann am" className="s-title" delay={0.3} />
      <Reveal delay={0.7}>
        <div className="s-big" style={fit(formatDate(f.record.timestamp), 13)}>
          {formatDate(f.record.timestamp)}
        </div>
      </Reveal>
      <Reveal delay={1.0} className="s-text" as="p">
        um <b>{formatTime(f.record.timestamp)}</b>
        {newYear ? ' – frohes neues Jahr! 🎆' : ''}
      </Reveal>
      <motion.div
        className="call-card"
        initial={{ y: -40, opacity: 0, scale: 0.9 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 20, delay: 1.6 }}
      >
        <Avatar name={f.contact.name} seed={f.contact.key} photo={f.contact.photo} size="calc(var(--u) * 13)" />
        <div className="call-card-text">
          <b>{f.contact.name}</b>
          <span>
            {outgoing ? 'Ausgehender Anruf' : 'Eingehender Anruf'} · {formatClock(f.record.duration)}
          </span>
        </div>
        <span className="call-card-icon">
          <PhoneIcon />
        </span>
      </motion.div>
      <Reveal delay={2.3} className="s-text s-muted" as="p">
        {outgoing ? `Du hast ${f.contact.name} angerufen.` : `${f.contact.name} hat dich angerufen.`}
      </Reveal>
    </Shell>
  )
}

function MinutesSlide({ stats, slide }: SlideProps) {
  const minutes = Math.round(stats.totals.seconds / 60)
  const facts = [{ emoji: '⏱️', text: `${continuousTime(stats.totals.seconds)}` }, ...minuteComparisons(stats.totals.seconds)]
  useSfx([[1.0, 'swish'], ...facts.map((_, i): SfxCue => [2.55 + i * 0.45, 'blip', { note: pentatonic(i * 2 + 2) }])])
  return (
    <Shell slide={slide}>
      <Kicker>{stats.year === null ? 'Insgesamt hast du' : `${stats.year} hast du`}</Kicker>
      <CountUp value={minutes} duration={2.2} delay={0.4} className="s-hero" style={fit(fmt(minutes), 26)} />
      <WordReveal text="Minuten telefoniert." className="s-title" delay={1.0} />
      <div className="facts">
        <Reveal delay={2.2} className="s-text s-small" as="p">
          Das sind …
        </Reveal>
        {facts.map((f, i) => (
          <Reveal key={i} delay={2.5 + i * 0.45} y={20}>
            <div className="s-fact">
              <span className="emoji">{f.emoji}</span>
              <span>{f.text}</span>
            </div>
          </Reveal>
        ))}
      </div>
    </Shell>
  )
}

function CallsSlide({ stats, slide }: SlideProps) {
  const t = stats.totals
  const share = stats.outgoingShare
  const people = stats.contacts.filter((c) => !c.isPrivate && c.calls > 0).slice(0, 14)
  useSfx([
    [0.8, 'swish'],
    ...people.map((_, i): SfxCue => [1.65 + i * 0.07, 'pop', { pitch: 0.85 + i * 0.045, gain: 0.55 }]),
    ...(Number.isNaN(share) ? [] : [[2.6, 'rise', { duration: 1.2 }] as SfxCue]),
  ])
  return (
    <Shell slide={slide}>
      <Kicker>In Zahlen</Kicker>
      <CountUp value={t.calls} duration={1.8} delay={0.3} className="s-hero" style={fit(fmt(t.calls), 26)} />
      <WordReveal text="Gespräche geführt" className="s-title" delay={0.8} />
      <Reveal delay={1.4} className="s-text" as="p">
        mit <b>{fmt(t.uniqueContacts)} verschiedenen Menschen</b>
      </Reveal>
      <div className="avatar-cloud" aria-hidden>
        {people.map((c, i) => (
          <Pop key={c.key} delay={1.6 + i * 0.07} rotate={i % 2 ? 20 : -20}>
            <Avatar name={c.name} seed={c.key} photo={c.photo} size={`calc(var(--u) * ${i < 3 ? 11 : 8})`} />
          </Pop>
        ))}
      </div>
      {!Number.isNaN(share) && (
        <Reveal delay={2.4}>
          <div className="split">
            <div className="split-labels">
              <span>
                <b>{formatPercent(share)}</b> selbst angerufen
              </span>
              <span>
                <b>{formatPercent(1 - share)}</b> angerufen worden
              </span>
            </div>
            <div className="split-bar">
              <motion.i initial={{ width: '0%' }} animate={{ width: `${share * 100}%` }} transition={{ duration: 1.2, delay: 2.6, ease }} />
            </div>
            <p className="s-text s-small s-muted">
              {share > 0.55
                ? 'Du greifst lieber selbst zum Hörer.'
                : share < 0.45
                  ? 'Meistens klingelt’s bei dir – du bist gefragt!'
                  : 'Perfekt ausgeglichen: Mal rufst du an, mal die anderen.'}
            </p>
          </div>
        </Reveal>
      )}
    </Shell>
  )
}

function ContactHero({ c, delay, size = 34 }: { c: ContactStats; delay: number; size?: number }) {
  return (
    <>
      <Pop delay={delay} className="hero-avatar">
        <span className="hero-avatar-glow" style={{ background: avatarGradient(c.key) }} />
        <Avatar name={c.name} seed={c.key} photo={c.photo} size={`calc(var(--u) * ${size})`} />
      </Pop>
      <Reveal delay={delay + 0.35}>
        <div className="s-big" style={fit(c.name, 13, 84, 0.78)}>
          {c.name}
        </div>
      </Reveal>
    </>
  )
}

function TopContactSlide({ stats, slide, confetti }: SlideProps) {
  const c = stats.topByCount[0]
  const revealed = useDelayed(1700)
  useConfettiAt(confetti, [slide.theme.accent, slide.theme.accent2, '#ffffff'], 2100)
  useSfx([
    [0.35, 'drumroll', { duration: 1.3 }],
    [1.7, 'tada'],
    [2.1, 'confetti'],
  ])
  const perWeek = c.calls / Math.max(1, stats.daysInPeriod / 7)
  const outShare = c.incoming + c.outgoing > 0 ? c.outgoing / (c.incoming + c.outgoing) : NaN
  return (
    <Shell slide={slide} center>
      <Kicker>Deine Nummer 1</Kicker>
      {!revealed ? (
        <WordReveal text="Eine Person stand ganz oben auf deiner Anrufliste …" className="s-title" delay={0.3} stagger={0.08} />
      ) : (
        <>
          <ContactHero c={c} delay={0} />
          <Reveal delay={0.7} className="s-text" as="p">
            <b>{fmt(c.calls)} Gespräche</b> · {formatDuration(c.totalSeconds)}
          </Reveal>
          <Reveal delay={1.1} className="s-text s-small s-muted" as="p">
            {perWeek >= 5 ? 'Ihr habt fast jeden Tag telefoniert.' : `Im Schnitt ${fmt(perWeek)}× pro Woche.`}
            {!Number.isNaN(outShare) &&
              (outShare >= 0.6
                ? ` Meistens hast du angerufen (${formatPercent(outShare)}).`
                : outShare <= 0.4
                  ? ` Meistens hat ${c.name} angerufen (${formatPercent(1 - outShare)}).`
                  : ' Ihr ruft euch ziemlich gleich oft an.')}
          </Reveal>
        </>
      )}
    </Shell>
  )
}

function TopListSlide({ stats, slide }: SlideProps) {
  const max = stats.topByCount[0]?.calls ?? 1
  useSfx([[0.3, 'swish'], ...stats.topByCount.map((_, i): SfxCue => [1.05 + i * 0.22, 'blip', { note: pentatonic(8 - i * 2) }])])
  return (
    <Shell slide={slide}>
      <Kicker>Deine Top 5</Kicker>
      <WordReveal text="Am häufigsten telefoniert mit" className="s-title" delay={0.3} />
      <ol className="toplist">
        {stats.topByCount.map((c, i) => (
          <motion.li
            key={c.key}
            initial={{ opacity: 0, x: 60 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 1.0 + i * 0.22, ease }}
          >
            <motion.span
              className="toplist-bar"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: c.calls / max }}
              transition={{ duration: 1, delay: 1.3 + i * 0.22, ease }}
            />
            <span className="toplist-rank">{i + 1}</span>
            <Avatar name={c.name} seed={c.key} photo={c.photo} size="calc(var(--u) * 10)" />
            <span className="toplist-name">{c.name}</span>
            <span className="toplist-value">{fmt(c.calls)}×</span>
          </motion.li>
        ))}
      </ol>
    </Shell>
  )
}

function Ring({ fraction, delay, children }: { fraction: number; delay: number; children: ReactNode }) {
  const r = 46
  const circ = 2 * Math.PI * r
  return (
    <div className="ring-wrap">
      <svg viewBox="0 0 100 100" className="ring-svg">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth="5" />
        <motion.circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--accent2)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: circ * (1 - Math.min(1, Math.max(0.02, fraction))) }}
          transition={{ duration: 1.6, delay, ease }}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="ring-inner">{children}</div>
    </div>
  )
}

function DurationKingSlide({ stats, slide }: SlideProps) {
  const c = stats.topByDuration[0]
  const same = stats.topByCount[0]?.key === c.key
  const share = c.totalSeconds / Math.max(1, stats.totals.seconds)
  useSfx([
    [0.35, 'pop', { pitch: 0.8 }],
    [0.8, 'rise', { duration: 1.5 }],
  ])
  return (
    <Shell slide={slide} center>
      <Kicker>Die meiste Zeit mit</Kicker>
      <Pop delay={0.3} rotate={0}>
        <Ring fraction={share} delay={0.8}>
          <Avatar name={c.name} seed={c.key} photo={c.photo} size="calc(var(--u) * 30)" />
        </Ring>
      </Pop>
      <Reveal delay={0.7}>
        <div className="s-big" style={fit(c.name, 12, 84, 0.78)}>
          {c.name}
        </div>
      </Reveal>
      <CountUp
        value={c.totalSeconds}
        duration={2}
        delay={1.1}
        format={(v) => formatDuration(v)}
        className="s-title"
        style={fit(formatDuration(c.totalSeconds), 9)}
        sound="ding"
      />
      <Reveal delay={1.8} className="s-text s-small s-muted" as="p">
        {formatPercent(share)} deiner gesamten Telefonzeit.
        {same ? ' Häufigste UND längste Gespräche – dein Mensch des Jahres!' : ''}
      </Reveal>
    </Shell>
  )
}

/**
 * Stoppuhr, deren Zeiger mehrmals um die Mitte des Zifferblatts rast.
 * Der Zeiger wird über das SVG-Attribut `rotate(winkel 50 56)` gedreht – so liegt der
 * Drehpunkt sicher in der Uhr (motion würde ihn relativ zum Zeiger selbst berechnen).
 */
function Stopwatch({ delay }: { delay: number }) {
  const reduce = useReducedMotion()
  const hand = useRef<SVGGElement>(null)
  const play = useSfxPlayer()
  useEffect(() => {
    const g = hand.current
    if (!g || reduce) return
    let step = 0
    const controls = animate(0, 360 * 3 + 120, {
      duration: 2.6,
      delay,
      ease: [0.3, 0, 0.2, 1],
      onUpdate: (angle) => {
        g.setAttribute('transform', `rotate(${angle.toFixed(2)} 50 56)`)
        const s = Math.floor(angle / 30)
        if (s > step) {
          step = s
          play('clack', { pitch: s % 2 ? 1 : 0.8 })
        }
      },
      onComplete: () => play('ding', { pitch: 0.94 }),
    })
    return () => controls.stop()
  }, [delay, reduce, play])
  return (
    <div className="stopwatch" aria-hidden>
      <svg viewBox="0 0 100 100">
        <rect x="42" y="2" width="16" height="9" rx="3" fill="currentColor" />
        <circle cx="50" cy="56" r="40" fill="none" stroke="currentColor" strokeWidth="6" />
        {Array.from({ length: 12 }, (_, i) => (
          <line
            key={i}
            x1="50"
            y1="22"
            x2="50"
            y2={i % 3 ? 26 : 29}
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            transform={`rotate(${i * 30} 50 56)`}
          />
        ))}
        <g ref={hand} transform="rotate(0 50 56)">
          <line x1="50" y1="56" x2="50" y2="26" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
        </g>
        <circle cx="50" cy="56" r="5" fill="var(--accent)" />
      </svg>
    </div>
  )
}

function LongestCallSlide({ stats, slide }: SlideProps) {
  const l = stats.longestCall!
  const d = l.record.duration
  useSfx([
    [0.25, 'pop', { pitch: 0.75 }],
    [1.4, 'swish'],
  ])
  return (
    <Shell slide={slide}>
      <Kicker>Dein Rekord-Gespräch</Kicker>
      <Pop delay={0.2} rotate={-30}>
        <Stopwatch delay={0.4} />
      </Pop>
      <CountUp value={d} duration={2.6} delay={0.4} format={formatClock} className="s-hero" style={fit(formatClock(d), 24)} sound={false} />
      <Reveal delay={1.4}>
        <div className="s-title">
          mit <span style={{ color: 'var(--accent)' }}>{l.contact.name}</span>
        </div>
      </Reveal>
      <Reveal delay={1.9} className="s-text" as="p">
        {formatDateWithWeekday(l.record.timestamp)} · ab {formatTime(l.record.timestamp)}
      </Reveal>
      <Reveal delay={2.5} className="s-text s-small s-muted" as="p">
        {d >= 2 * 3600
          ? 'Hoffentlich war der Akku voll. 🔋'
          : d >= 3600
            ? 'Über eine Stunde am Stück – da gab’s offenbar viel zu erzählen.'
            : 'Kurz und intensiv – auch das zählt!'}
      </Reveal>
    </Shell>
  )
}

function ClockSlide({ stats, slide }: SlideProps) {
  const reduce = useReducedMotion()
  const max = Math.max(...stats.hourCalls, 1)
  const hint =
    stats.nightShare >= 0.15
      ? `🦉 ${formatPercent(stats.nightShare)} deiner Gesprächszeit liegt nach 22 Uhr.`
      : stats.morningShare >= 0.12
        ? `🐦 ${formatPercent(stats.morningShare)} deiner Gesprächszeit liegt vor 9 Uhr.`
        : `Am liebsten telefonierst du ${WEEKDAYS[stats.peakWeekday].toLowerCase()}s.`
  // Harfen-Glissando, während die Balken (ab der Prime-Time) wachsen
  useSfx([
    ...Array.from({ length: 12 }, (_, i): SfxCue => [0.5 + i * 0.08, 'blip', { note: pentatonic(i), gain: 0.7 }]),
    [1.45, 'pop', { pitch: 1.2 }],
    [1.5, 'sparkle', { duration: 0.5 }],
    [1.65, 'ding', { pitch: 0.9 }],
  ])
  return (
    <Shell slide={slide} center>
      <Kicker>Deine Telefon-Zeit</Kicker>
      <div className="radial">
        <svg viewBox="-100 -100 200 200">
          {/* Deckende Scheibe: keine Deko-Sterne hinter dem Zifferblatt */}
          <circle r="31" className="radial-face" />
          <circle r="30" fill="currentColor" fillOpacity={0.12} />
          {stats.hourCalls.map((v, i) => {
            const a = (i / 24) * 360
            const len = 10 + (v / max) * 52
            return (
              <g key={i} transform={`rotate(${a})`}>
                <motion.line
                  x1="0"
                  y1="-36"
                  x2="0"
                  y2={-36 - len}
                  stroke={i === stats.peakHour ? 'var(--accent2)' : 'currentColor'}
                  strokeOpacity={i === stats.peakHour ? 1 : 0.85}
                  strokeWidth="8"
                  strokeLinecap="round"
                  initial={reduce ? false : { pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.7, delay: 0.5 + ((i - stats.peakHour + 24) % 24) * 0.04, ease }}
                />
              </g>
            )
          })}
          {[0, 6, 12, 18].map((h) => {
            const a = (h / 24) * Math.PI * 2 - Math.PI / 2
            return (
              <text key={h} x={Math.cos(a) * 18} y={Math.sin(a) * 18 + 4} textAnchor="middle" className="radial-label">
                {h}
              </text>
            )
          })}
          <motion.path
            className="radial-star"
            d="M0 -10Q0 0 10 0Q0 0 0 10Q0 0 -10 0Q0 0 0 -10Z"
            initial={reduce ? { opacity: 0 } : { scale: 0, rotate: -120, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 240, damping: 13, delay: 1.45 }}
          />
        </svg>
      </div>
      <Reveal delay={1.6}>
        <div className="s-big">{stats.peakHour} Uhr</div>
      </Reveal>
      <Reveal delay={2.0} className="s-text" as="p">
        ist deine Prime-Time. Am meisten los ist <b>{WEEKDAYS[stats.peakWeekday]}s</b>.
      </Reveal>
      <Reveal delay={2.5} className="s-text s-small s-muted" as="p">
        {hint}
      </Reveal>
    </Shell>
  )
}

function MonthsSlide({ stats, slide }: SlideProps) {
  const max = Math.max(...stats.monthSeconds, 1)
  const b = stats.busiestDay
  // Jeder Monat ein Ton – je höher der Balken, desto höher der Ton
  useSfx([
    [0.3, 'ding', { pitch: 0.84 }],
    ...stats.monthSeconds.map((v, i): SfxCue => [1.02 + i * 0.07, 'blip', { note: pentatonic(Math.round((v / max) * 9)), gain: i === stats.peakMonth ? 1.2 : 0.7 }]),
  ])
  return (
    <Shell slide={slide}>
      <Kicker>Dein Telefon-Jahr</Kicker>
      <Reveal delay={0.3}>
        <div className="s-big" style={fit(MONTHS[stats.peakMonth], 14)}>
          {MONTHS[stats.peakMonth]}
        </div>
      </Reveal>
      <Reveal delay={0.6} className="s-text" as="p">
        war dein Rekordmonat: <b>{fmt(stats.monthSeconds[stats.peakMonth] / 60)} Minuten</b>.
      </Reveal>
      <div className="bars" aria-hidden>
        {stats.monthSeconds.map((v, i) => (
          <div key={i} className={`bar ${i === stats.peakMonth ? 'is-peak' : ''}`}>
            <motion.i
              initial={{ scaleY: 0 }}
              animate={{ scaleY: Math.max(0.03, v / max) }}
              transition={{ duration: 0.8, delay: 1.0 + i * 0.07, ease }}
            />
            <span>{MONTHS_SHORT[i].slice(0, 1)}</span>
          </div>
        ))}
      </div>
      {b && (
        <Reveal delay={2.2} className="s-text s-small" as="p">
          Rekordtag: <b>{formatDate(dayKeyToTs(b.day))}</b> mit {fmt(b.calls)} Anrufen. Was war da los? 👀
        </Reveal>
      )}
    </Shell>
  )
}

function StreakSlide({ stats, slide }: SlideProps) {
  const cs = stats.contactStreak
  const useContact = !!cs && cs.days >= 3 && cs.days >= stats.longestStreak.days * 0.25
  const days = useContact ? cs!.days : stats.longestStreak.days
  const shown = Math.min(days, 42)
  useSfx([[0.7, 'swish'], ...Array.from({ length: Math.ceil(shown / 2) }, (_, i): SfxCue => [1.12 + i * 0.06, 'blip', { note: pentatonic(i), gain: 0.5 }])])
  return (
    <Shell slide={slide}>
      <Kicker>Deine längste Serie</Kicker>
      <CountUp value={days} duration={1.6} delay={0.3} className="s-hero" style={fit(fmt(days), 28)} />
      <WordReveal text="Tage in Folge" className="s-title" delay={0.7} />
      <div className="streak-grid" aria-hidden>
        {Array.from({ length: 42 }, (_, i) => (
          <motion.i
            key={i}
            className={i < shown ? 'on' : ''}
            initial={{ scale: 0.3, opacity: 0.3 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.3, delay: 1.1 + i * 0.03 }}
          />
        ))}
      </div>
      <Reveal delay={2.0} className="s-text" as="p">
        {useContact ? (
          <>
            hast du jeden Tag mit <b>{cs!.contact.name}</b> telefoniert ({formatDate(dayKeyToTs(cs!.start))} –{' '}
            {formatDate(dayKeyToTs(cs!.end))}).
          </>
        ) : (
          <>hast du jeden Tag mindestens ein Gespräch geführt.</>
        )}
      </Reveal>
      {useContact && stats.longestStreak.days > days && (
        <Reveal delay={2.5} className="s-text s-small s-muted" as="p">
          Insgesamt hast du sogar {fmt(stats.longestStreak.days)} Tage am Stück telefoniert.
        </Reveal>
      )}
    </Shell>
  )
}

function MissedSlide({ stats, slide }: SlideProps) {
  const m = stats.mostMissed
  // Vibrieren im Takt der Wackel-Animation (Zyklus 2,2 s, Wackeln bei 60–84 %)
  useSfx([
    [1.32, 'buzz', { duration: 0.48 }],
    [0.8, 'swish'],
    [3.52, 'buzz', { duration: 0.48, gain: 0.8 }],
    [5.72, 'buzz', { duration: 0.48, gain: 0.6 }],
  ])
  return (
    <Shell slide={slide}>
      <Kicker>Sorry, verpasst!</Kicker>
      <div className="missed-phone" aria-hidden>
        <span className="missed-badge">{fmt(stats.totals.missed)}</span>
        <PhoneIcon />
      </div>
      <CountUp value={stats.totals.missed} duration={1.4} delay={0.4} className="s-hero" style={fit(fmt(stats.totals.missed), 26)} dingPitch={0.75} />
      <WordReveal text="Anrufe nicht angenommen" className="s-title" delay={0.8} />
      {m && (
        <Reveal delay={1.8} className="s-text" as="p">
          Am hartnäckigsten: <b>{m.contact.name}</b> mit {fmt(m.count)} {m.count === 1 ? 'Versuch' : 'Versuchen'}.
        </Reveal>
      )}
      {stats.totals.unanswered > 0 && (
        <Reveal delay={2.4} className="s-text s-small s-muted" as="p">
          Und {fmt(stats.totals.unanswered)}× ging bei den anderen keiner ran. Ausgleichende Gerechtigkeit. 😉
        </Reveal>
      )}
    </Shell>
  )
}

function PersonalitySlide({ stats, slide, confetti }: SlideProps) {
  const p = stats.personality
  const revealed = useDelayed(1500)
  useConfettiAt(confetti, [slide.theme.accent, slide.theme.accent2, '#ffffff'], 1900)
  useSfx([
    [0.35, 'drumroll', { duration: 1.1 }],
    [1.5, 'tada'],
    [1.9, 'confetti'],
  ])
  return (
    <Shell slide={slide} center>
      <Kicker>Dein Telefon-Typ</Kicker>
      {!revealed ? (
        <WordReveal text="Und dein Telefon-Typ ist …" className="s-title" delay={0.3} stagger={0.1} />
      ) : (
        <>
          <Pop delay={0} className="badge" rotate={-90}>
            <span className="badge-burst" />
            <span className="badge-emoji">{p.emoji}</span>
          </Pop>
          <Reveal delay={0.35}>
            <div className="s-big" style={fit(p.title, 12, 84, 0.78)}>
              {p.title}
            </div>
          </Reveal>
          <Reveal delay={0.8} className="s-text" as="p">
            <b>{p.tagline}</b>
          </Reveal>
          <Reveal delay={1.2} className="s-text s-small s-muted" as="p">
            {p.description}
          </Reveal>
        </>
      )}
    </Shell>
  )
}

function SummarySlide({ stats, slide, onShare, onGallery, onReplay, onHome, endAction }: SlideProps) {
  const year = stats.year === null ? 'Alle Jahre' : String(stats.year)
  const tiles: [string, string][] = [
    ['Minuten', fmt(stats.totals.seconds / 60)],
    ['Gespräche', fmt(stats.totals.calls)],
    ['Längstes', stats.longestCall ? formatClock(stats.longestCall.record.duration) : '–'],
    ['Typ', stats.personality.title],
  ]
  useSfx([
    [0.1, 'outro'],
    ...stats.topByDuration.slice(0, 3).map((_, i): SfxCue => [0.32 + i * 0.12, 'pop', { pitch: 0.9 + i * 0.15, gain: 0.7 }]),
    ...tiles.map((_, i): SfxCue => [0.95 + i * 0.1, 'blip', { note: pentatonic(5 + i), gain: 0.5 }]),
  ])
  return (
    <Shell slide={slide} className="summary">
      <Reveal delay={0.1}>
        <div className="summary-title">
          Dein <span>{year}</span> am Telefon
        </div>
      </Reveal>
      <div className="summary-avatars" aria-hidden>
        {stats.topByDuration.slice(0, 3).map((c, i) => (
          <div key={c.key} className={`sa sa-${i}`}>
            <Pop delay={0.3 + i * 0.12}>
              <Avatar name={c.name} seed={c.key} photo={c.photo} size={`calc(var(--u) * ${i === 0 ? 22 : 16})`} />
            </Pop>
          </div>
        ))}
      </div>
      <div className="summary-cols">
        <Reveal delay={0.6}>
          <h3>Top-Kontakte</h3>
          <ol>
            {stats.topByCount.map((c, i) => (
              <li key={c.key}>
                <span>{i + 1}</span>
                <span>{c.name}</span>
              </li>
            ))}
          </ol>
        </Reveal>
        <Reveal delay={0.75}>
          <h3>Top nach Zeit</h3>
          <ol>
            {stats.topByDuration.map((c, i) => (
              <li key={c.key}>
                <span>{i + 1}</span>
                <span>{c.name}</span>
              </li>
            ))}
          </ol>
        </Reveal>
      </div>
      <div className="summary-tiles">
        {tiles.map(([label, value], i) => (
          <Reveal key={label} delay={0.9 + i * 0.1} y={16}>
            <div className="tile">
              <span>{label}</span>
              {/\d/.test(value) ? <b style={fit(value, 6.4, 34, 0.78)}>{value}</b> : <b className="wrap">{value}</b>}
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal delay={1.4} className="summary-actions-wrap">
        <div className="summary-actions">
          <button className="btn btn-primary" onClick={onShare}>
            <ShareIcon width={20} /> Teilen
          </button>
          <button className="btn btn-ghost" onClick={onGallery} aria-label="Alle Karten">
            <GridIcon width={20} /> Alle Karten
          </button>
          {endAction === 'home' && onHome ? (
            <button className="btn btn-ghost icon-only" onClick={onHome} aria-label="Zur Startseite">
              <HomeIcon width={20} />
            </button>
          ) : (
            <button className="btn btn-ghost icon-only" onClick={onReplay} aria-label="Nochmal ansehen">
              <ReplayIcon width={20} />
            </button>
          )}
        </div>
      </Reveal>
    </Shell>
  )
}

export const SLIDE_COMPONENTS: Record<SlideDef['kind'], (p: SlideProps) => ReactNode> = {
  intro: IntroSlide,
  firstCall: FirstCallSlide,
  minutes: MinutesSlide,
  calls: CallsSlide,
  topContact: TopContactSlide,
  topList: TopListSlide,
  durationKing: DurationKingSlide,
  longestCall: LongestCallSlide,
  clock: ClockSlide,
  months: MonthsSlide,
  streak: StreakSlide,
  missed: MissedSlide,
  personality: PersonalitySlide,
  summary: SummarySlide,
}
