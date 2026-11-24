/** Deutsche Formatierung für Zahlen, Dauern und Daten. */

const nf = new Intl.NumberFormat('de-DE')
const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

export const fmt = (n: number) => nf.format(Math.round(n))
export const fmt1 = (n: number) => nf1.format(n)

export function plural(n: number, one: string, many: string): string {
  return `${fmt(n)} ${Math.round(n) === 1 ? one : many}`
}

/** "3 Std. 12 Min.", "45 Min.", "52 Sek." */
export function formatDuration(seconds: number, opts: { long?: boolean } = {}): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (opts.long) {
    const parts: string[] = []
    if (h) parts.push(plural(h, 'Stunde', 'Stunden'))
    if (m) parts.push(plural(m, 'Minute', 'Minuten'))
    if (!h && sec) parts.push(plural(sec, 'Sekunde', 'Sekunden'))
    return parts.join(' ') || '0 Sekunden'
  }
  if (h) return m ? `${fmt(h)} Std. ${m} Min.` : `${fmt(h)} Std.`
  if (m) return sec && m < 10 ? `${m} Min. ${sec} Sek.` : `${m} Min.`
  return `${sec} Sek.`
}

/** Stoppuhr-Format: "3:12:45" bzw. "12:45" */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

export const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
]
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
/** Montag = 0 … Sonntag = 6 */
export const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** Wochentag mit Montag = 0 */
export function weekdayIndex(d: Date): number {
  return (d.getDay() + 6) % 7
}

/** "14. Februar" bzw. "14. Februar 2026" */
export function formatDate(ts: number, withYear = false): string {
  const d = new Date(ts)
  return `${d.getDate()}. ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`
}

/** "Freitag, 14. Februar" */
export function formatDateWithWeekday(ts: number, withYear = false): string {
  const d = new Date(ts)
  return `${WEEKDAYS[weekdayIndex(d)]}, ${formatDate(ts, withYear)}`
}

export function formatShortDate(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`
}

/** "22:41 Uhr" */
export function formatTime(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} Uhr`
}

export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)} %`
}

/** Lokaler Tages-Schlüssel "2026-02-14" */
export function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function dayKeyToTs(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 12).getTime()
}
