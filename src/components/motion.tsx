import { animate, motion, useReducedMotion, type Transition } from 'motion/react'
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

export const ease = [0.22, 1, 0.36, 1] as const

/** Blendet Kinder mit Versatz ein (von unten, mit leichter Unschärfe). */
export function Reveal({
  children,
  delay = 0,
  y = 28,
  className,
  style,
  as = 'div',
}: {
  children: ReactNode
  delay?: number
  y?: number
  className?: string
  style?: CSSProperties
  as?: 'div' | 'p' | 'span' | 'h2'
}) {
  const reduce = useReducedMotion()
  const Comp = motion[as]
  return (
    <Comp
      className={className}
      style={style}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y, filter: 'blur(10px)' }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.7, delay, ease }}
    >
      {children}
    </Comp>
  )
}

/** Text Wort für Wort aus einer Maske schieben. */
export function WordReveal({
  text,
  delay = 0,
  stagger = 0.06,
  className,
  as = 'h2',
}: {
  text: string
  delay?: number
  stagger?: number
  className?: string
  as?: 'h2' | 'p' | 'div'
}) {
  const reduce = useReducedMotion()
  const Comp = as
  const words = text.split(' ')
  return (
    <Comp className={className} aria-label={text}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="word-mask" aria-hidden>
            <motion.span
              initial={reduce ? { opacity: 0 } : { y: '110%', rotate: 6 }}
              animate={reduce ? { opacity: 1 } : { y: '0%', rotate: 0 }}
              transition={{ duration: 0.75, delay: delay + i * stagger, ease }}
            >
              {w}
            </motion.span>
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </Comp>
  )
}

/** Zahl, die hochzählt. */
export function CountUp({
  value,
  duration = 2,
  delay = 0,
  format = (n: number) => new Intl.NumberFormat('de-DE').format(Math.round(n)),
  className,
  style,
}: {
  value: number
  duration?: number
  delay?: number
  format?: (n: number) => string
  className?: string
  style?: CSSProperties
}) {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (reduce) {
      el.textContent = format(value)
      return
    }
    el.textContent = format(0)
    const controls = animate(0, value, {
      duration,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = format(v)
      },
    })
    return () => controls.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration, delay, reduce])
  return (
    <motion.span
      ref={ref}
      className={className}
      style={style}
      initial={{ opacity: 0, scale: reduce ? 1 : 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.6, delay, ease }}
      aria-label={format(value)}
    >
      {format(0)}
    </motion.span>
  )
}

/** Pop-Effekt mit Feder (für Avatare, Badges …) */
export function Pop({
  children,
  delay = 0,
  className,
  style,
  rotate = -12,
  transition,
}: {
  children: ReactNode
  delay?: number
  className?: string
  style?: CSSProperties
  rotate?: number
  transition?: Transition
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      style={style}
      initial={reduce ? { opacity: 0 } : { scale: 0, rotate, opacity: 0 }}
      animate={reduce ? { opacity: 1 } : { scale: 1, rotate: 0, opacity: 1 }}
      transition={transition ?? { type: 'spring', stiffness: 260, damping: 16, delay }}
    >
      {children}
    </motion.div>
  )
}

/** Verzögert das Anzeigen (für „Spannungs“-Momente). */
export function useDelayed(ms: number): boolean {
  const [ready, setReady] = useState(ms <= 0)
  useEffect(() => {
    if (ms <= 0) return
    const t = setTimeout(() => setReady(true), ms)
    return () => clearTimeout(t)
  }, [ms])
  return ready
}
