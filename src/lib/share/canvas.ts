import { DISPLAY, TEXT } from '../fonts'
import type { Decor, Theme } from '../themes'

/** Kleine Werkzeugkiste fürs Zeichnen der Teilen-Grafiken. */

export const EMOJI_FALLBACK = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'

export function font(weight: number, size: number, family: 'display' | 'text' = 'text'): string {
  return `${weight} ${Math.round(size)}px "${family === 'display' ? DISPLAY : TEXT}", ${EMOJI_FALLBACK}`
}

export function setSpacing(ctx: CanvasRenderingContext2D, px: number): void {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in c) c.letterSpacing = `${px}px`
}

/** Größte Schriftgröße, bei der der Text in maxWidth passt. */
export function fitSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  family: 'display' | 'text',
  maxWidth: number,
  maxSize: number,
  minSize: number,
): number {
  let size = maxSize
  ctx.font = font(weight, size, family)
  const w = ctx.measureText(text).width
  if (w > maxWidth) size = Math.max(minSize, Math.floor((size * maxWidth) / w))
  return size
}

/** Bricht Text in Zeilen um; kürzt mit „…“, wenn maxLines überschritten wird. */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 99): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test
    } else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  // Einzelne überlange Wörter hart kürzen
  const fixed = lines.map((l) => ellipsize(ctx, l, maxWidth))
  if (fixed.length > maxLines) {
    const kept = fixed.slice(0, maxLines)
    kept[maxLines - 1] = ellipsize(ctx, kept[maxLines - 1] + ' …', maxWidth)
    return kept
  }
  return fixed
}

export function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1)
  return t.trimEnd() + '…'
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

/** Deterministischer Zufall für Deko-Elemente */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

let noiseCanvas: HTMLCanvasElement | null = null
function noise(): HTMLCanvasElement {
  if (noiseCanvas) return noiseCanvas
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(256, 256)
  const rand = seeded(7)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rand() * 255)
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 22
  }
  ctx.putImageData(img, 0, 0)
  noiseCanvas = c
  return c
}

/** Gekringeltes Telefonkabel (Trochoide) als Pfad */
export function cordPath(ctx: CanvasRenderingContext2D, x0: number, y0: number, length: number, loops: number, r: number, angle = 0): void {
  ctx.save()
  ctx.translate(x0, y0)
  ctx.rotate(angle)
  ctx.beginPath()
  const steps = loops * 40
  const a = length / (loops * Math.PI * 2)
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * loops * Math.PI * 2
    const x = a * t - r * Math.sin(t)
    const y = r * Math.cos(t)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.restore()
}

export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.fill()
}

/** Bereich der Karte, den die Deko freihalten soll (Inhalt, Kopf- und Fußzeile). */
export interface DecorSpace {
  /** Ober- und Unterkante des Inhalts */
  contentTop: number
  contentBottom: number
  /** Ab hier bzw. bis hier stehen Kopf- und Fußzeile */
  headerBottom: number
  footerTop: number
}

/** Wie CSS `linear-gradient(<angle>deg, …)` – damit Karten und Slides gleich aussehen. */
export function cssLinearGradient(ctx: CanvasRenderingContext2D, w: number, h: number, angleDeg: number): CanvasGradient {
  const a = (angleDeg * Math.PI) / 180
  const dx = Math.sin(a)
  const dy = -Math.cos(a)
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2
  return ctx.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half)
}

/** Hintergrund mit Verlauf, Deko-Motiv und feiner Körnung. */
export function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, theme: Theme, decor: Decor, seed = 1, space?: DecorSpace): void {
  const g = cssLinearGradient(ctx, w, h, 160)
  g.addColorStop(0, theme.bg)
  g.addColorStop(1, theme.bg2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)

  const rand = seeded(seed)
  ctx.save()
  switch (decor) {
    case 'rings': {
      ctx.strokeStyle = withAlpha(theme.accent2, 0.35)
      const cx = w * 0.92
      const cy = h * 0.12
      for (let i = 1; i <= 9; i++) {
        ctx.lineWidth = 10 - i * 0.6
        ctx.beginPath()
        ctx.arc(cx, cy, i * 120, 0, Math.PI * 2)
        ctx.stroke()
      }
      break
    }
    case 'cord': {
      // Telefonkabel waagerecht in den größten freien Streifen – nie durch den Text
      const lw = 14
      const free: [number, number][] = space
        ? [
            [space.contentBottom + 36, space.footerTop - 24],
            [space.headerBottom + 24, space.contentTop - 36],
          ]
        : [[h * 0.8, h * 0.92]]
      // Am liebsten unter dem Text (wie in der Slide), sonst im größeren Streifen
      const size = (b: [number, number]) => b[1] - b[0]
      const [y0, y1] = size(free[0]) >= 2 * 60 + lw ? free[0] : free.reduce((best, b) => (size(b) > size(best) ? b : best))
      const r = Math.min(60, (y1 - y0 - lw) / 2)
      if (r >= 22) {
        ctx.strokeStyle = withAlpha(theme.accent2, 0.55)
        ctx.lineWidth = lw
        ctx.lineCap = 'round'
        cordPath(ctx, -60, (y0 + y1) / 2, w + 140, 11, r)
        ctx.stroke()
      }
      break
    }
    case 'waves': {
      // Wie in der Slide: Equalizer-Balken unten, halbtransparent in der Deko-Farbe
      ctx.fillStyle = withAlpha(theme.accent2, 0.5)
      const n = 22
      const u = w / 100
      const bw = w / n
      const bottom = space ? space.footerTop - 24 : h - 4 * u
      const room = space ? bottom - (space.contentBottom + 28) : 36 * u
      const scale = Math.min(1, room / (36 * u))
      if (scale >= 0.3) {
        for (let i = 0; i < n; i++) {
          const bh = (14 + 22 * Math.abs(Math.sin(i * 0.7))) * u * scale
          roundRect(ctx, i * bw + bw * 0.2, bottom - bh, bw * 0.6, bh, Math.min(bw * 0.3, bh / 2))
          ctx.fill()
        }
      }
      break
    }
    case 'blobs': {
      for (let i = 0; i < 4; i++) {
        const x = rand() * w
        const y = rand() * h
        const r = (0.35 + rand() * 0.35) * w
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r)
        rg.addColorStop(0, withAlpha(i % 2 ? theme.accent2 : theme.accent, 0.35))
        rg.addColorStop(1, withAlpha(i % 2 ? theme.accent2 : theme.accent, 0))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, w, h)
      }
      break
    }
    case 'sparkles': {
      // Sterne rahmen den Inhalt ein – keiner landet auf Text oder Grafiken
      let drawn = 0
      for (let i = 0; i < 80 && drawn < 22; i++) {
        const alpha = 0.3 + rand() * 0.5
        const x = rand() * w
        const y = rand() * h
        const r = 10 + rand() * 34
        const onContent =
          space && y + r > space.contentTop - 24 && y - r < space.contentBottom + 24 && x + r > w * 0.07 && x - r < w * 0.93
        // Kopf- und Fußzeile ebenfalls frei lassen
        const onFrame = space && (y - r < space.headerBottom + 16 || y + r > space.footerTop - 16)
        if (onContent || onFrame) continue
        ctx.fillStyle = withAlpha(drawn % 3 ? theme.accent2 : theme.accent, alpha)
        sparkle(ctx, x, y, r)
        drawn++
      }
      break
    }
    case 'sunburst': {
      ctx.fillStyle = withAlpha(theme.accent2, 0.16)
      const cx = w / 2
      const cy = h * 0.42
      const rays = 24
      for (let i = 0; i < rays; i += 2) {
        const a0 = (i / rays) * Math.PI * 2
        const a1 = ((i + 1) / rays) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.arc(cx, cy, h * 1.2, a0, a1)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'dots': {
      ctx.fillStyle = withAlpha(theme.accent2, 0.28)
      const step = 54
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          const dist = Math.hypot(x - w, y - h) / Math.hypot(w, h)
          const r = Math.max(0, 9 * (1 - dist * 1.3))
          if (r > 0.6) {
            ctx.beginPath()
            ctx.arc(x, y, r, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
      break
    }
    case 'grid': {
      ctx.strokeStyle = withAlpha(theme.fg, 0.08)
      ctx.lineWidth = 2
      for (let x = 0; x < w; x += 90) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
        ctx.stroke()
      }
      for (let y = 0; y < h; y += 90) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }
      break
    }
  }
  ctx.restore()

  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  ctx.fillStyle = ctx.createPattern(noise(), 'repeat')!
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

/** Avatar mit Initialen und Farbverlauf (aus dem Namen abgeleitet) */
export function drawAvatar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, label: string, theme: Theme, seedName: string): void {
  const hue = hashString(seedName) % 360
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  g.addColorStop(0, `hsl(${hue} 95% 62%)`)
  g.addColorStop(1, `hsl(${(hue + 50) % 360} 90% 52%)`)
  ctx.save()
  ctx.fillStyle = withAlpha(theme.fg, 0.18)
  ctx.beginPath()
  ctx.arc(cx, cy, r + r * 0.09, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const size = fitSize(ctx, label, 800, 'display', r * 1.3, r * 0.78, 10)
  ctx.font = font(800, size, 'display')
  ctx.fillText(label, cx, cy + size * 0.04)
  ctx.restore()
}
