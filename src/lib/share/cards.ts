import type { SlideDef } from '../slides'
import { periodLabel, shareName } from '../slides'
import type { ContactStats, WrappedStats } from '../stats'
import type { Theme } from '../themes'
import { continuousTime, minuteComparisons } from '../funfacts'
import {
  fmt,
  formatClock,
  formatDate,
  formatDateWithWeekday,
  formatDuration,
  formatPercent,
  formatTime,
  dayKeyToTs,
  MONTHS,
  MONTHS_SHORT,
  WEEKDAYS,
} from '../format'
import { initials } from '../phone'
import { loadFonts } from '../fonts'
import {
  drawAvatar,
  drawBackground,
  ellipsize,
  fitSize,
  font,
  roundRect,
  setSpacing,
  withAlpha,
  wrapLines,
  sparkle,
  type DecorSpace,
} from './canvas'

export type CardFormat = 'story' | 'post'
export const CARD_SIZE: Record<CardFormat, [number, number]> = { story: [1080, 1920], post: [1080, 1350] }

export interface CardOptions {
  format: CardFormat
  anonymize: boolean
}

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

type Block =
  | { type: 'kicker'; text: string }
  | { type: 'hero'; text: string; max?: number }
  | { type: 'title'; text: string; size?: number; maxLines?: number; color?: 'fg' | 'accent' }
  | { type: 'text'; text: string; size?: number; maxLines?: number; weight?: number; muted?: boolean }
  | { type: 'avatar'; label: string; seed: string; size?: number }
  | { type: 'badge'; emoji: string }
  | { type: 'list'; items: { label: string; value: string; seed: string }[] }
  | { type: 'bars'; values: number[]; labels: string[]; highlight: number }
  | { type: 'clock'; values: number[]; highlight: number }
  | { type: 'split'; left: string; right: string; leftLabel: string; rightLabel: string; frac: number }
  | { type: 'facts'; items: string[] }
  | { type: 'spacer'; size: number }

interface Layout {
  blocks: Block[]
  align: 'left' | 'center'
}

const PAD = 84

/** Titelgröße so wählen, dass auch das längste Einzelwort in eine Zeile passt. */
function titleSize(ctx: CanvasRenderingContext2D, b: Extract<Block, { type: 'title' }>, width: number, k: number): number {
  const base = (b.size ?? 88) * k
  const longest = b.text.split(/\s+/).reduce((a, w) => (w.length > a.length ? w : a), '')
  return Math.min(base, fitSize(ctx, longest, 800, 'display', width, base, 24))
}

function blockHeight(ctx: CanvasRenderingContext2D, b: Block, width: number, k: number): number {
  switch (b.type) {
    case 'kicker':
      return 66 * k
    case 'hero': {
      const size = fitSize(ctx, b.text, 800, 'display', width, (b.max ?? 300) * k, 60)
      return size * 1.02
    }
    case 'title': {
      const size = titleSize(ctx, b, width, k)
      ctx.font = font(800, size, 'display')
      return wrapLines(ctx, b.text, width, b.maxLines ?? 3).length * size * 1.08
    }
    case 'text': {
      const size = (b.size ?? 44) * k
      ctx.font = font(b.weight ?? 500, size)
      return wrapLines(ctx, b.text, width, b.maxLines ?? 3).length * size * 1.3
    }
    case 'avatar':
      return (b.size ?? 300) * k
    case 'badge':
      return 300 * k
    case 'list':
      return b.items.length * 118 * k
    case 'bars':
      return 440 * k
    case 'clock':
      return 600 * k
    case 'split':
      return 210 * k
    case 'facts':
      return b.items.length * 86 * k
    case 'spacer':
      return b.size * k
  }
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  b: Block,
  x: number,
  y: number,
  width: number,
  k: number,
  theme: Theme,
  align: 'left' | 'center',
): void {
  const cx = x + width / 2
  const tx = align === 'center' ? cx : x
  ctx.textAlign = align
  ctx.textBaseline = 'top'
  switch (b.type) {
    case 'kicker': {
      ctx.font = font(700, 30 * k)
      setSpacing(ctx, 5 * k)
      const label = b.text.toUpperCase()
      const w = ctx.measureText(label).width + 52 * k
      const px = align === 'center' ? cx - w / 2 : x
      ctx.fillStyle = theme.fg
      roundRect(ctx, px, y, w, 62 * k, 31 * k)
      ctx.fill()
      ctx.fillStyle = theme.bg
      ctx.textAlign = 'left'
      ctx.fillText(label, px + 26 * k, y + 16 * k)
      setSpacing(ctx, 0)
      break
    }
    case 'hero': {
      const size = fitSize(ctx, b.text, 800, 'display', width, (b.max ?? 300) * k, 60)
      ctx.font = font(800, size, 'display')
      ctx.fillStyle = theme.accent
      ctx.fillText(b.text, tx, y)
      break
    }
    case 'title': {
      const size = titleSize(ctx, b, width, k)
      ctx.font = font(800, size, 'display')
      ctx.fillStyle = b.color === 'accent' ? theme.accent : theme.fg
      wrapLines(ctx, b.text, width, b.maxLines ?? 3).forEach((line, i) => ctx.fillText(line, tx, y + i * size * 1.08))
      break
    }
    case 'text': {
      const size = (b.size ?? 44) * k
      ctx.font = font(b.weight ?? 500, size)
      ctx.fillStyle = b.muted ? withAlpha(theme.fg, 0.75) : theme.fg
      wrapLines(ctx, b.text, width, b.maxLines ?? 3).forEach((line, i) => ctx.fillText(line, tx, y + i * size * 1.3))
      break
    }
    case 'avatar': {
      const r = ((b.size ?? 300) * k) / 2
      drawAvatar(ctx, align === 'center' ? cx : x + r, y + r, r * 0.92, b.label, theme, b.seed)
      break
    }
    case 'badge': {
      const r = 150 * k
      const bx = align === 'center' ? cx : x + r
      ctx.save()
      ctx.translate(bx, y + r)
      ctx.fillStyle = theme.accent
      ctx.beginPath()
      const spikes = 14
      for (let i = 0; i <= spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2
        const rr = i % 2 ? r * 0.84 : r
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      ctx.fill()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = font(400, r * 0.95)
      ctx.fillText(b.emoji, 0, r * 0.06)
      ctx.restore()
      break
    }
    case 'list': {
      const rowH = 118 * k
      b.items.forEach((item, i) => {
        const ry = y + i * rowH
        ctx.textAlign = 'left'
        ctx.fillStyle = i === 0 ? theme.accent : withAlpha(theme.fg, 0.9)
        ctx.font = font(800, 54 * k, 'display')
        ctx.fillText(String(i + 1), x, ry + 22 * k)
        drawAvatar(ctx, x + 132 * k, ry + 50 * k, 40 * k, initials(item.label), theme, item.seed)
        ctx.font = font(700, 46 * k)
        ctx.fillStyle = theme.fg
        const valueW = (() => {
          ctx.font = font(500, 36 * k)
          return ctx.measureText(item.value).width
        })()
        ctx.font = font(700, 46 * k)
        ctx.fillText(ellipsize(ctx, item.label, width - 200 * k - valueW - 30 * k), x + 196 * k, ry + 24 * k)
        ctx.textAlign = 'right'
        ctx.font = font(500, 36 * k)
        ctx.fillStyle = withAlpha(theme.fg, 0.75)
        ctx.fillText(item.value, x + width, ry + 32 * k)
        if (i < b.items.length - 1) {
          ctx.fillStyle = withAlpha(theme.fg, 0.14)
          ctx.fillRect(x, ry + rowH - 6 * k, width, 2 * k)
        }
      })
      break
    }
    case 'bars': {
      const h = 400 * k
      const n = b.values.length
      const gap = 14 * k
      const bw = (width - gap * (n - 1)) / n
      const max = Math.max(...b.values, 1)
      b.values.forEach((v, i) => {
        const bh = Math.max(10 * k, (v / max) * (h - 50 * k))
        const bx = x + i * (bw + gap)
        ctx.fillStyle = i === b.highlight ? theme.accent2 : withAlpha(theme.fg, 0.85)
        roundRect(ctx, bx, y + h - 50 * k - bh, bw, bh, Math.min(bw / 2, 22 * k))
        ctx.fill()
        ctx.fillStyle = withAlpha(theme.fg, i === b.highlight ? 1 : 0.7)
        ctx.textAlign = 'center'
        ctx.font = font(i === b.highlight ? 700 : 500, 24 * k)
        ctx.fillText(b.labels[i], bx + bw / 2, y + h - 36 * k)
      })
      break
    }
    case 'clock': {
      const r = 290 * k
      const ccx = align === 'center' ? cx : x + r
      const ccy = y + r + 10 * k
      const max = Math.max(...b.values, 1)
      ctx.save()
      ctx.fillStyle = withAlpha(theme.fg, 0.12)
      ctx.beginPath()
      ctx.arc(ccx, ccy, r * 0.34, 0, Math.PI * 2)
      ctx.fill()
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 - Math.PI / 2
        const len = r * 0.12 + (b.values[i] / max) * r * 0.54
        const r0 = r * 0.38
        ctx.strokeStyle = i === b.highlight ? theme.accent2 : withAlpha(theme.fg, 0.88)
        ctx.lineWidth = 24 * k
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(ccx + Math.cos(a) * r0, ccy + Math.sin(a) * r0)
        ctx.lineTo(ccx + Math.cos(a) * (r0 + len), ccy + Math.sin(a) * (r0 + len))
        ctx.stroke()
      }
      ctx.fillStyle = theme.fg
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = font(700, 30 * k)
      for (const [label, i] of [['0', 0], ['6', 6], ['12', 12], ['18', 18]] as const) {
        const a = (i / 24) * Math.PI * 2 - Math.PI / 2
        ctx.fillText(label, ccx + Math.cos(a) * r * 0.2, ccy + Math.sin(a) * r * 0.2)
      }
      // Stern in der Mitte des Zifferblatts (wie in der Slide)
      ctx.fillStyle = theme.accent2
      sparkle(ctx, ccx, ccy, r * 0.09)
      ctx.restore()
      break
    }
    case 'split': {
      const barY = y + 120 * k
      const barH = 56 * k
      ctx.textAlign = 'left'
      ctx.font = font(800, 60 * k, 'display')
      ctx.fillStyle = theme.accent
      ctx.fillText(b.left, x, y)
      ctx.textAlign = 'right'
      ctx.fillStyle = theme.fg
      ctx.fillText(b.right, x + width, y)
      ctx.font = font(500, 30 * k)
      ctx.fillStyle = withAlpha(theme.fg, 0.8)
      ctx.textAlign = 'left'
      ctx.fillText(b.leftLabel, x, y + 70 * k)
      ctx.textAlign = 'right'
      ctx.fillText(b.rightLabel, x + width, y + 70 * k)
      ctx.fillStyle = withAlpha(theme.fg, 0.25)
      roundRect(ctx, x, barY, width, barH, barH / 2)
      ctx.fill()
      ctx.fillStyle = theme.accent
      roundRect(ctx, x, barY, Math.max(barH, width * b.frac), barH, barH / 2)
      ctx.fill()
      break
    }
    case 'facts': {
      b.items.forEach((text, i) => {
        const fy = y + i * 86 * k
        // Wie in der Slide: leicht getönt und durchscheinend
        roundRect(ctx, x, fy, width, 70 * k, 35 * k)
        ctx.fillStyle = withAlpha(theme.fg, 0.13)
        ctx.fill()
        ctx.fillStyle = theme.fg
        ctx.textAlign = 'left'
        ctx.font = font(600, 34 * k)
        ctx.fillText(ellipsize(ctx, text, width - 60 * k), x + 30 * k, fy + 17 * k)
      })
      break
    }
    case 'spacer':
      break
  }
}

/** Kopf- und Fußzeile; Inhalt steht zwischen CONTENT_TOP und h − CONTENT_BOTTOM. */
const CONTENT_TOP = 190
const CONTENT_BOTTOM = 150
const HEADER_BOTTOM = 128
const FOOTER_TOP = 104

function drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number, theme: Theme, period: string): void {
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillStyle = theme.fg
  ctx.font = font(800, 34, 'display')
  setSpacing(ctx, 2)
  ctx.fillText('CALLS WRAPPED', PAD, 78)
  setSpacing(ctx, 0)
  ctx.font = font(700, 32)
  const pw = ctx.measureText(period).width + 48
  ctx.strokeStyle = theme.fg
  ctx.lineWidth = 4
  roundRect(ctx, w - PAD - pw, 66, pw, 62, 31)
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.fillText(period, w - PAD - pw / 2, 80)

  ctx.font = font(600, 30)
  ctx.fillStyle = withAlpha(theme.fg, 0.85)
  ctx.textAlign = 'left'
  ctx.fillText('#CallsWrapped', PAD, h - FOOTER_TOP)
  ctx.textAlign = 'right'
  ctx.fillText('calls-wrapped.de', w - PAD, h - FOOTER_TOP)
  ctx.textAlign = 'left'
}

// ---------------------------------------------------------------------------
// Inhalte der einzelnen Karten
// ---------------------------------------------------------------------------

function nameOf(c: ContactStats, o: CardOptions) {
  return shareName(c, o.anonymize)
}

function contactBlocks(c: ContactStats, o: CardOptions): Block[] {
  const name = nameOf(c, o)
  return [{ type: 'avatar', label: initials(name), seed: c.key }, { type: 'spacer', size: 10 }, { type: 'title', text: name, size: 104, maxLines: 2, color: 'accent' }]
}

function layoutFor(slide: SlideDef, s: WrappedStats, o: CardOptions): Layout {
  const t = s.totals
  const year = periodLabel(s)
  const inYear = s.year === null ? 'insgesamt' : year
  switch (slide.kind) {
    case 'intro':
      return {
        align: 'left',
        blocks: [
          { type: 'kicker', text: 'Mein Jahr am Telefon' },
          { type: 'hero', text: year, max: 340 },
          { type: 'title', text: 'Wer, wie oft, wie lange.', size: 84 },
          { type: 'text', text: `${fmt(t.calls)} Gespräche · ${fmt(t.seconds / 60)} Minuten · ${fmt(t.uniqueContacts)} Menschen`, muted: true },
        ],
      }
    case 'firstCall': {
      const f = s.firstCall!
      return {
        align: 'left',
        blocks: [
          { type: 'kicker', text: `Mein erster Anruf ${s.year ?? ''}`.trim() },
          { type: 'title', text: `${formatDate(f.record.timestamp)}, ${formatTime(f.record.timestamp)}`, size: 92 },
          { type: 'spacer', size: 10 },
          ...contactBlocks(f.contact, o),
          { type: 'text', text: `${f.record.direction === 'outgoing' ? 'Ich habe angerufen' : 'Ich wurde angerufen'} – ${formatDuration(f.record.duration)} lang.`, muted: true },
        ],
      }
    }
    case 'minutes': {
      const facts = [`⏱️  ${continuousTime(t.seconds)}`, ...minuteComparisons(t.seconds).map((f) => `${f.emoji}  ${f.text}`)]
      return {
        align: 'left',
        blocks: [
          { type: 'kicker', text: s.year === null ? 'Ich habe insgesamt' : `Ich habe ${year}` },
          { type: 'hero', text: fmt(t.seconds / 60) },
          { type: 'title', text: 'Minuten telefoniert', size: 92 },
          { type: 'spacer', size: 20 },
          { type: 'facts', items: o.format === 'post' ? facts.slice(0, 2) : facts },
        ],
      }
    }
    case 'calls': {
      const blocks: Block[] = [
        { type: 'kicker', text: `${inYear} in Zahlen` },
        { type: 'hero', text: fmt(t.calls) },
        { type: 'title', text: 'Gespräche', size: 92 },
        { type: 'text', text: `mit ${fmt(t.uniqueContacts)} verschiedenen Menschen`, muted: true },
      ]
      if (!Number.isNaN(s.outgoingShare)) {
        blocks.push({ type: 'spacer', size: 30 }, {
          type: 'split',
          left: formatPercent(s.outgoingShare),
          right: formatPercent(1 - s.outgoingShare),
          leftLabel: 'selbst angerufen',
          rightLabel: 'angerufen worden',
          frac: s.outgoingShare,
        })
      }
      return { align: 'left', blocks }
    }
    case 'topContact': {
      const c = s.topByCount[0]
      const perWeek = c.calls / Math.max(1, s.daysInPeriod / 7)
      return {
        align: 'center',
        blocks: [
          { type: 'kicker', text: 'Meine Nummer 1' },
          { type: 'spacer', size: 10 },
          ...contactBlocks(c, o),
          { type: 'text', text: `${fmt(c.calls)} Gespräche · ${formatDuration(c.totalSeconds)}`, weight: 700 },
          { type: 'text', text: perWeek >= 5 ? 'Fast jeden Tag am Telefon.' : `Im Schnitt ${fmt(perWeek)}× pro Woche.`, muted: true },
        ],
      }
    }
    case 'topList':
      return {
        align: 'left',
        blocks: [
          { type: 'kicker', text: 'Meine Top 5' },
          { type: 'title', text: 'Am häufigsten telefoniert mit', size: 64, maxLines: 2 },
          { type: 'spacer', size: 16 },
          { type: 'list', items: s.topByCount.map((c) => ({ label: nameOf(c, o), value: `${fmt(c.calls)}×`, seed: c.key })) },
        ],
      }
    case 'durationKing': {
      const c = s.topByDuration[0]
      return {
        align: 'center',
        blocks: [
          { type: 'kicker', text: 'Die meiste Zeit mit' },
          { type: 'spacer', size: 10 },
          ...contactBlocks(c, o),
          { type: 'hero', text: formatDuration(c.totalSeconds), max: 120 },
          { type: 'text', text: `${formatPercent(c.totalSeconds / Math.max(1, t.seconds))} meiner gesamten Gesprächszeit`, muted: true },
        ],
      }
    }
    case 'longestCall': {
      const l = s.longestCall!
      return {
        align: 'left',
        blocks: [
          { type: 'kicker', text: 'Mein längstes Gespräch' },
          { type: 'hero', text: formatClock(l.record.duration) },
          { type: 'title', text: `mit ${nameOf(l.contact, o)}`, size: 84, maxLines: 2, color: 'fg' },
          { type: 'text', text: `${formatDateWithWeekday(l.record.timestamp)} · ab ${formatTime(l.record.timestamp)}`, muted: true },
        ],
      }
    }
    case 'clock':
      return {
        align: 'center',
        blocks: [
          { type: 'kicker', text: 'Meine Telefon-Zeit' },
          { type: 'clock', values: s.hourCalls, highlight: s.peakHour },
          { type: 'title', text: `${s.peakHour} Uhr`, size: 120, color: 'accent' },
          { type: 'text', text: `Lieblingstag: ${WEEKDAYS[s.peakWeekday]}`, weight: 700 },
        ],
      }
    case 'months': {
      const b = s.busiestDay
      return {
        align: 'left',
        blocks: [
          { type: 'kicker', text: 'Mein Telefon-Jahr' },
          { type: 'title', text: MONTHS[s.peakMonth], size: 120, color: 'accent', maxLines: 1 },
          { type: 'text', text: 'war mein Rekordmonat', weight: 700 },
          { type: 'spacer', size: 20 },
          { type: 'bars', values: s.monthSeconds, labels: MONTHS_SHORT.map((m) => m.slice(0, 1)), highlight: s.peakMonth },
          ...(b ? [{ type: 'text', text: `Rekordtag: ${formatDate(dayKeyToTs(b.day))} mit ${fmt(b.calls)} Anrufen`, muted: true } as Block] : []),
        ],
      }
    }
    case 'streak': {
      const cs = s.contactStreak
      const useContact = cs && cs.days >= 3 && cs.days >= s.longestStreak.days * 0.25
      const days = useContact ? cs!.days : s.longestStreak.days
      return {
        align: 'left',
        blocks: [
          { type: 'kicker', text: 'Meine längste Serie' },
          { type: 'hero', text: fmt(days) },
          { type: 'title', text: 'Tage in Folge', size: 92 },
          {
            type: 'text',
            text: useContact ? `mit ${nameOf(cs!.contact, o)} telefoniert` : 'jeden Tag mindestens ein Gespräch',
            weight: 700,
          },
        ],
      }
    }
    case 'missed': {
      const m = s.mostMissed
      return {
        align: 'left',
        blocks: [
          { type: 'kicker', text: 'Sorry, verpasst!' },
          { type: 'hero', text: fmt(t.missed) },
          { type: 'title', text: 'Anrufe nicht angenommen', size: 80 },
          ...(m ? [{ type: 'text', text: `Am hartnäckigsten: ${nameOf(m.contact, o)} (${fmt(m.count)}×)`, weight: 700 } as Block] : []),
        ],
      }
    }
    case 'personality': {
      const p = s.personality
      return {
        align: 'center',
        blocks: [
          { type: 'kicker', text: 'Mein Telefon-Typ' },
          { type: 'spacer', size: 10 },
          { type: 'badge', emoji: p.emoji },
          { type: 'spacer', size: 10 },
          { type: 'title', text: p.title, size: 96, color: 'accent', maxLines: 2 },
          { type: 'text', text: p.tagline, weight: 700, size: 46 },
          { type: 'text', text: o.anonymize ? p.description.replace(s.topByDuration[0]?.name ?? '\u0000', nameOf(s.topByDuration[0], o)) : p.description, muted: true, size: 38, maxLines: 4 },
        ],
      }
    }
    case 'summary':
      return { align: 'left', blocks: [] }
  }
}

// ---------------------------------------------------------------------------
// Zusammenfassung (eigenes Layout)
// ---------------------------------------------------------------------------

function drawSummary(ctx: CanvasRenderingContext2D, w: number, top: number, bottom: number, s: WrappedStats, theme: Theme, o: CardOptions) {
  const x = PAD
  const width = w - PAD * 2
  const story = o.format === 'story'
  // Zwei feste Größen-Sets: viel Platz (Story) bzw. kompakt (Post)
  const z = story
    ? { r: 150, title: 76, gap: 56, head: 32, row: 62, rowFont: 40, tileH: 196, tileGap: 26, label: 30, value: 66 }
    : { r: 92, title: 0, gap: 34, head: 28, row: 50, rowFont: 34, tileH: 150, tileGap: 20, label: 26, value: 56 }
  const avatarsH = z.r * 2.3
  const titleH = z.title ? z.title * 1.1 + z.gap * 0.6 : 0
  const listH = z.head + 18 + 5 * z.row
  const tilesH = 2 * z.tileH + z.tileGap
  const total = titleH + avatarsH + z.gap + listH + z.gap + tilesH
  let y = top + Math.max(0, (bottom - top - total) / 2)

  ctx.textBaseline = 'top'
  if (z.title) {
    ctx.textAlign = 'center'
    ctx.fillStyle = theme.fg
    const label = s.year === null ? 'Meine Telefon-Bilanz' : `Mein ${s.year} am Telefon`
    ctx.font = font(800, fitSize(ctx, label, 800, 'display', width, z.title, 30), 'display')
    ctx.fillText(label, w / 2, y)
    y += titleH
  }

  // Collage der Top 3: Platz 1 groß in der Mitte, 2 und 3 seitlich dahinter
  const top3 = s.topByDuration.slice(0, 3)
  const r = z.r
  const spots: [number, number, number][] = [
    [w / 2, y + r * 1.05, r * 1.08],
    [w / 2 - r * 1.62, y + r * 1.2, r * 0.8],
    [w / 2 + r * 1.62, y + r * 1.2, r * 0.8],
  ]
  for (const i of [1, 2, 0]) {
    const c = top3[i]
    if (!c) continue
    const [ax, ay, ar] = spots[i]
    drawAvatar(ctx, ax, ay, ar, initials(shareName(c, o.anonymize)), theme, c.key)
  }
  y += avatarsH + z.gap

  ctx.textAlign = 'left'
  const colGap = 40
  const colW = (width - colGap) / 2
  const col2 = x + colW + colGap
  ctx.font = font(700, z.head)
  ctx.fillStyle = withAlpha(theme.fg, 0.75)
  ctx.fillText('Top-Kontakte', x, y)
  ctx.fillText('Top nach Zeit', col2, y)
  y += z.head + 18
  const lists = [s.topByCount, s.topByDuration]
  lists.forEach((list, col) => {
    const cx = col === 0 ? x : col2
    list.slice(0, 5).forEach((c, i) => {
      const ry = y + i * z.row
      ctx.font = font(800, z.rowFont * 0.9, 'display')
      ctx.fillStyle = theme.accent
      ctx.fillText(String(i + 1), cx, ry + z.rowFont * 0.06)
      ctx.font = font(700, z.rowFont)
      ctx.fillStyle = theme.fg
      ctx.fillText(ellipsize(ctx, shareName(c, o.anonymize), colW - z.rowFont * 1.2), cx + z.rowFont * 1.2, ry)
    })
  })
  y += 5 * z.row + z.gap

  const tiles: [string, string][] = [
    ['Minuten', fmt(s.totals.seconds / 60)],
    ['Gespräche', fmt(s.totals.calls)],
    ['Längstes Gespräch', s.longestCall ? formatClock(s.longestCall.record.duration) : '–'],
    ['Telefon-Typ', s.personality.title],
  ]
  tiles.forEach(([label, value], i) => {
    const tx = i % 2 === 0 ? x : col2
    const ty = y + Math.floor(i / 2) * (z.tileH + z.tileGap)
    ctx.fillStyle = withAlpha(theme.fg, 0.12)
    roundRect(ctx, tx, ty, colW, z.tileH, 30)
    ctx.fill()
    ctx.textAlign = 'left'
    ctx.font = font(600, z.label)
    ctx.fillStyle = withAlpha(theme.fg, 0.8)
    ctx.fillText(label, tx + 28, ty + 26)
    const size = fitSize(ctx, value, 800, 'display', colW - 56, z.value, 22)
    ctx.font = font(800, size, 'display')
    ctx.fillStyle = theme.accent
    ctx.fillText(value, tx + 28, ty + z.tileH - 30 - size)
  })
}

// ---------------------------------------------------------------------------
// Öffentliche API
// ---------------------------------------------------------------------------

export async function renderCard(slide: SlideDef, s: WrappedStats, o: CardOptions): Promise<HTMLCanvasElement> {
  await loadFonts()
  const [w, h] = CARD_SIZE[o.format]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const theme = slide.theme
  const seed = slide.kind.length * 31
  const top = CONTENT_TOP
  const bottom = h - CONTENT_BOTTOM

  if (slide.kind === 'summary') {
    drawBackground(ctx, w, h, theme, slide.decor, seed)
    drawFrame(ctx, w, h, theme, periodLabel(s))
    drawSummary(ctx, w, top, bottom, s, theme, o)
    return canvas
  }

  const layout = layoutFor(slide, s, o)
  const width = w - PAD * 2
  const avail = bottom - top
  const gap = 34
  let k = 1
  let total = 0
  for (let attempt = 0; attempt < 4; attempt++) {
    total = layout.blocks.reduce((sum, b, i) => sum + blockHeight(ctx, b, width, k) + (i ? gap * k : 0), 0)
    if (total <= avail) break
    k *= Math.max(0.6, (avail / total) * 0.98)
  }
  let y = top + Math.max(0, (avail - total) / 2)
  // Erst den Inhalt vermessen, dann die Deko so legen, dass sie den Text nicht berührt
  const space: DecorSpace = { contentTop: y, contentBottom: y + total, headerBottom: HEADER_BOTTOM, footerTop: h - FOOTER_TOP }
  drawBackground(ctx, w, h, theme, slide.decor, seed, space)
  drawFrame(ctx, w, h, theme, periodLabel(s))
  layout.blocks.forEach((b, i) => {
    if (i) y += gap * k
    drawBlock(ctx, b, PAD, y, width, k, theme, layout.align)
    y += blockHeight(ctx, b, width, k)
  })
  return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht erzeugt werden.'))), 'image/png'),
  )
}

export function cardFileName(slide: SlideDef, s: WrappedStats, format: CardFormat): string {
  const slug = slide.label
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
  return `calls-wrapped-${s.year ?? 'alle'}-${slug}-${format}.png`
}

export function shareText(slide: SlideDef, s: WrappedStats): string {
  const y = periodLabel(s)
  switch (slide.kind) {
    case 'minutes':
      return `${fmt(s.totals.seconds / 60)} Minuten habe ich ${y === 'Alle Jahre' ? 'insgesamt' : y} telefoniert 📞 #CallsWrapped`
    case 'personality':
      return `Mein Telefon-Typ: ${s.personality.title} ${s.personality.emoji} #CallsWrapped`
    case 'longestCall':
      return `Mein längstes Telefonat: ${formatClock(s.longestCall?.record.duration ?? 0)} 🤯 #CallsWrapped`
    default:
      return `Mein Calls Wrapped ${y} 📞 #CallsWrapped`
  }
}
