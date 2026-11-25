import { memo } from 'react'
import type { Decor as DecorKind, Theme } from '../lib/themes'
import { seeded } from '../lib/share/canvas'

const W = 100
const H = 177.78

function trochoid(x0: number, y0: number, length: number, loops: number, r: number): string {
  const steps = loops * 36
  const a = length / (loops * Math.PI * 2)
  let d = ''
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * loops * Math.PI * 2
    const x = x0 + a * t - r * Math.sin(t)
    const y = y0 + r * Math.cos(t)
    d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`
  }
  return d
}

function Sparkle({ x, y, r }: { x: number; y: number; r: number }) {
  return <path d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`} />
}

/** Animierte Hintergrund-Motive der Slides. */
export const Decor = memo(function Decor({ kind, theme }: { kind: DecorKind; theme: Theme }) {
  const c = theme.accent2
  const rand = seeded(kind.length * 17)
  switch (kind) {
    case 'rings':
      return (
        <svg className="slide-decor" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          {Array.from({ length: 6 }, (_, i) => (
            <circle
              key={i}
              className="d-ring"
              cx={86}
              cy={22}
              r={70}
              fill="none"
              stroke={c}
              strokeWidth={1.1}
              style={{ animationDelay: `${i * 0.75}s` }}
            />
          ))}
        </svg>
      )
    case 'cord':
      return (
        <svg className="slide-decor" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          <g className="d-swing">
            <path className="d-draw" d={trochoid(-10, 150, 125, 10, 6.5)} fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" pathLength={1} />
          </g>
          <g className="d-swing" style={{ animationDelay: '-2s' }}>
            <path className="d-draw" d={trochoid(-10, 22, 125, 9, 4.5)} fill="none" stroke={c} strokeOpacity={0.45} strokeWidth={1.2} strokeLinecap="round" pathLength={1} style={{ animationDelay: '0.3s' }} />
          </g>
        </svg>
      )
    case 'waves':
      return (
        <svg className="slide-decor" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
          {Array.from({ length: 22 }, (_, i) => {
            const bw = W / 22
            const h = 14 + 22 * Math.abs(Math.sin(i * 0.7))
            return (
              <rect
                key={i}
                className="d-eq"
                x={i * bw + bw * 0.2}
                y={H - h - 4}
                width={bw * 0.6}
                height={h}
                rx={bw * 0.3}
                fill={c}
                fillOpacity={0.5}
                style={{ animationDelay: `${-rand() * 1.2}s`, animationDuration: `${0.7 + rand() * 0.8}s` }}
              />
            )
          })}
        </svg>
      )
    case 'blobs':
      return (
        <div className="slide-decor">
          <div className="d-blob" style={{ background: theme.accent, left: '-20%', top: '-10%' }} />
          <div className="d-blob" style={{ background: c, right: '-25%', top: '30%', animationDelay: '-4s' }} />
          <div className="d-blob" style={{ background: theme.accent, left: '10%', bottom: '-20%', animationDelay: '-8s' }} />
        </div>
      )
    case 'sparkles': {
      // Sterne nur am Rand – sie rahmen den Inhalt ein und landen nie auf Text oder Grafiken
      const stars: { x: number; y: number; r: number; delay: number; duration: number }[] = []
      for (let i = 0; i < 200 && stars.length < 18; i++) {
        const x = rand() * W
        const y = rand() * H
        const r = 1.5 + rand() * 3.5
        const delay = -rand() * 3
        const duration = 2 + rand() * 2.5
        const onContent = x + r > 8 && x - r < W - 8 && y + r > 24 && y - r < H - 28
        if (!onContent) stars.push({ x, y, r, delay, duration })
      }
      return (
        <svg className="slide-decor" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          {stars.map((st, i) => (
            <g key={i} className="d-twinkle" fill={i % 3 ? c : theme.accent} style={{ animationDelay: `${st.delay}s`, animationDuration: `${st.duration}s` }}>
              <Sparkle x={st.x} y={st.y} r={st.r} />
            </g>
          ))}
        </svg>
      )
    }
    case 'sunburst':
      return (
        <svg className="slide-decor" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          <g className="d-spin" style={{ transformOrigin: '50px 75px' }}>
            {Array.from({ length: 12 }, (_, i) => {
              const a0 = (i / 12) * Math.PI * 2
              const a1 = a0 + Math.PI / 12
              const R = 220
              return (
                <path
                  key={i}
                  d={`M50 75L${50 + Math.cos(a0) * R} ${75 + Math.sin(a0) * R}L${50 + Math.cos(a1) * R} ${75 + Math.sin(a1) * R}Z`}
                  fill={c}
                  fillOpacity={0.14}
                />
              )
            })}
          </g>
        </svg>
      )
    case 'dots':
      return (
        <svg className="slide-decor" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          <g className="d-drift">
            {Array.from({ length: 13 * 23 }, (_, i) => {
              const x = (i % 13) * 8 + 2
              const y = Math.floor(i / 13) * 8 + 2
              const dist = Math.hypot(x - W, y - H) / Math.hypot(W, H)
              const r = Math.max(0, 1.3 * (1 - dist * 1.25))
              return r > 0.1 ? <circle key={i} cx={x} cy={y} r={r} fill={c} fillOpacity={0.4} /> : null
            })}
          </g>
        </svg>
      )
    case 'grid':
      return (
        <svg className="slide-decor" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          <g className="d-pan" stroke={theme.fg} strokeOpacity={0.09} strokeWidth={0.3}>
            {Array.from({ length: 14 }, (_, i) => (
              <line key={`v${i}`} x1={i * 9} y1={-20} x2={i * 9} y2={H + 20} />
            ))}
            {Array.from({ length: 24 }, (_, i) => (
              <line key={`h${i}`} x1={-20} y1={i * 9} x2={W + 20} y2={i * 9} />
            ))}
          </g>
          <circle className="d-pulse" cx={80} cy={150} r={30} fill={c} fillOpacity={0.22} />
        </svg>
      )
  }
})
