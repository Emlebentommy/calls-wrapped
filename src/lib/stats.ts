import type { CallRecord } from './types'
import { dayKey, weekdayIndex } from './format'
import { cleanName, formatNumber, isPrivateNumber, numberKey } from './phone'
import { computePersonality, type Personality } from './personality'

export interface Contact {
  key: string
  /** Anzeigename (Kontaktname oder formatierte Nummer) */
  name: string
  hasName: boolean
  /** Häufigste Nummer dieses Kontakts ('' bei unterdrückter Nummer) */
  number: string
  isPrivate: boolean
  /** Profilbild aus den Kontakten (data:-URL), falls vorhanden */
  photo?: string
}

export interface Streak {
  days: number
  start: string
  end: string
}

export interface ContactStats extends Contact {
  calls: number
  incoming: number
  outgoing: number
  totalSeconds: number
  longestSeconds: number
  longestCall?: CallRecord
  /** Verpasste/abgelehnte Anrufe dieser Person */
  missedFrom: number
  /** Eigene Anrufe, bei denen niemand rangegangen ist */
  unansweredTo: number
  activeDays: number
  streak: Streak
  firstTs: number
  lastTs: number
}

export interface CallRef {
  record: CallRecord
  contact: ContactStats
}

export interface WrappedStats {
  /** null = gesamter Zeitraum */
  year: number | null
  /** Erster/letzter Tag, für den Daten vorliegen (innerhalb des Zeitraums) */
  rangeStart: number
  rangeEnd: number
  daysInPeriod: number
  totals: {
    calls: number
    seconds: number
    incoming: number
    outgoing: number
    unknownDirection: number
    missed: number
    unanswered: number
    blocked: number
    uniqueContacts: number
    avgSeconds: number
    medianSeconds: number
    activeDays: number
    shortCalls: number
    longCalls: number
  }
  contacts: ContactStats[]
  topByCount: ContactStats[]
  topByDuration: ContactStats[]
  longestCall: CallRef | null
  firstCall: CallRef | null
  hourCalls: number[]
  hourSeconds: number[]
  weekdayCalls: number[]
  weekdaySeconds: number[]
  monthCalls: number[]
  monthSeconds: number[]
  peakHour: number
  peakWeekday: number
  peakMonth: number
  busiestDay: { day: string; calls: number; seconds: number } | null
  longestStreak: Streak
  contactStreak: (Streak & { contact: ContactStats }) | null
  mostMissed: { contact: ContactStats; count: number } | null
  /** Anteil der Gesprächszeit zwischen 22 und 5 Uhr */
  nightShare: number
  /** Anteil der Gesprächszeit zwischen 5 und 9 Uhr */
  morningShare: number
  weekendShare: number
  /** Anteil ausgehender Gespräche (NaN, wenn Richtung unbekannt) */
  outgoingShare: number
  /** Anteil der Gesprächszeit mit der Top-Person */
  topShare: number
  personality: Personality
}

export const isConnected = (r: CallRecord) =>
  r.duration > 0 && (r.direction === 'incoming' || r.direction === 'outgoing' || r.direction === 'unknown')

export const isMissed = (r: CallRecord) =>
  r.direction === 'missed' || r.direction === 'rejected' || r.direction === 'voicemail'

// ---------------------------------------------------------------------------
// Kontakte zusammenführen
// ---------------------------------------------------------------------------

/**
 * Ordnet jedem Anruf eine Person zu. Ein Mensch mit mehreren Nummern (Handy,
 * Festnetz) wird über den Kontaktnamen zusammengefasst; Nummern ohne Namen
 * bekommen den Namen, der irgendwo sonst für diese Nummer auftaucht.
 */
export function buildContactResolver(records: CallRecord[], renames: Record<string, string> = {}, photos?: Map<string, string>) {
  const nameVotes = new Map<string, Map<string, number>>()
  for (const r of records) {
    const name = cleanName(r.name)
    if (!name) continue
    const nk = numberKey(r.number)
    if (nk === 'private') continue
    let votes = nameVotes.get(nk)
    if (!votes) nameVotes.set(nk, (votes = new Map()))
    votes.set(name, (votes.get(name) ?? 0) + 1)
  }
  const nameByNumber = new Map<string, string>()
  for (const [nk, votes] of nameVotes) {
    nameByNumber.set(nk, [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0])
  }

  const contacts = new Map<string, Contact & { numberVotes: Map<string, number> }>()
  const cache = new Map<CallRecord, Contact>()

  const resolve = (r: CallRecord): Contact => {
    const hit = cache.get(r)
    if (hit) return hit
    const nk = numberKey(r.number)
    const name = cleanName(r.name) ?? nameByNumber.get(nk)
    const key = name ? 'c:' + name.toLowerCase().replace(/\s+/g, ' ') : nk
    let c = contacts.get(key)
    if (!c) {
      const isPrivate = !name && (nk === 'private' || isPrivateNumber(r.number))
      c = {
        key,
        name: renames[key] ?? name ?? (isPrivate ? 'Unbekannte Nummer' : formatNumber(r.number)),
        hasName: Boolean(renames[key] ?? name),
        number: isPrivate ? '' : r.number,
        isPrivate,
        numberVotes: new Map(),
      }
      contacts.set(key, c)
    }
    if (!c.photo && photos && r.number) {
      const photo = photos.get(nk)
      if (photo) c.photo = photo
    }
    if (r.number) {
      const v = (c.numberVotes.get(r.number) ?? 0) + 1
      c.numberVotes.set(r.number, v)
      if (v > (c.numberVotes.get(c.number) ?? 0)) {
        c.number = r.number
        if (!c.hasName) c.name = formatNumber(r.number)
      }
    }
    cache.set(r, c)
    return c
  }
  return resolve
}

// ---------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------

function dayNumber(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

export function longestStreak(days: Iterable<string>): Streak {
  const sorted = [...new Set(days)].sort()
  let best: Streak = { days: 0, start: '', end: '' }
  let runStart = 0
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && dayNumber(sorted[i]) - dayNumber(sorted[i - 1]) !== 1) runStart = i
    const len = i - runStart + 1
    if (len > best.days) best = { days: len, start: sorted[runStart], end: sorted[i] }
  }
  return best
}

function argmax(values: number[]): number {
  let idx = 0
  for (let i = 1; i < values.length; i++) if (values[i] > values[idx]) idx = i
  return idx
}

function median(values: number[]): number {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

// ---------------------------------------------------------------------------
// Jahre
// ---------------------------------------------------------------------------

export interface YearInfo {
  year: number
  calls: number
  seconds: number
}

export function availableYears(records: CallRecord[]): YearInfo[] {
  const map = new Map<number, YearInfo>()
  for (const r of records) {
    const y = new Date(r.timestamp).getFullYear()
    let info = map.get(y)
    if (!info) map.set(y, (info = { year: y, calls: 0, seconds: 0 }))
    if (isConnected(r)) {
      info.calls++
      info.seconds += r.duration
    }
  }
  return [...map.values()].filter((y) => y.calls > 0).sort((a, b) => b.year - a.year)
}

/** Wrapped-Logik: aktuelles Jahr, außer es ist noch ganz jung (dann Vorjahr). */
export function defaultYear(years: YearInfo[], now = new Date()): number | null {
  if (!years.length) return null
  const current = now.getFullYear()
  const cur = years.find((y) => y.year === current)
  const previous = years.find((y) => y.year < current)
  if (cur && cur.calls >= 10 && (now.getMonth() >= 2 || !previous)) return current
  return previous?.year ?? years[0].year
}

// ---------------------------------------------------------------------------
// Hauptberechnung
// ---------------------------------------------------------------------------

export interface StatsOptions {
  year: number | null
  now?: Date
  renames?: Record<string, string>
  hidden?: string[]
  /** Nummern-Schlüssel → Profilbild */
  photos?: Map<string, string>
}

export function computeStats(allRecords: CallRecord[], opts: StatsOptions): WrappedStats {
  const now = opts.now ?? new Date()
  const resolve = buildContactResolver(allRecords, opts.renames, opts.photos)
  const hidden = new Set(opts.hidden ?? [])

  const inPeriod = allRecords.filter((r) => {
    if (opts.year !== null && new Date(r.timestamp).getFullYear() !== opts.year) return false
    return !hidden.has(resolve(r).key)
  })

  const perContact = new Map<string, ContactStats & { days: Set<string> }>()
  const getStats = (r: CallRecord) => {
    const c = resolve(r)
    let s = perContact.get(c.key)
    if (!s) {
      s = {
        ...c,
        calls: 0,
        incoming: 0,
        outgoing: 0,
        totalSeconds: 0,
        longestSeconds: 0,
        missedFrom: 0,
        unansweredTo: 0,
        activeDays: 0,
        streak: { days: 0, start: '', end: '' },
        firstTs: Infinity,
        lastTs: -Infinity,
        days: new Set(),
      }
      perContact.set(c.key, s)
    }
    // Name/Nummer können sich während des Durchlaufs noch verbessert haben
    s.name = c.name
    s.number = c.number
    s.hasName = c.hasName
    s.photo = c.photo
    return s
  }

  const hourCalls = Array(24).fill(0)
  const hourSeconds = Array(24).fill(0)
  const weekdayCalls = Array(7).fill(0)
  const weekdaySeconds = Array(7).fill(0)
  const monthCalls = Array(12).fill(0)
  const monthSeconds = Array(12).fill(0)
  const dayTotals = new Map<string, { calls: number; seconds: number }>()
  const durations: number[] = []

  const totals: WrappedStats['totals'] = {
    calls: 0,
    seconds: 0,
    incoming: 0,
    outgoing: 0,
    unknownDirection: 0,
    missed: 0,
    unanswered: 0,
    blocked: 0,
    uniqueContacts: 0,
    avgSeconds: 0,
    medianSeconds: 0,
    activeDays: 0,
    shortCalls: 0,
    longCalls: 0,
  }

  let nightSeconds = 0
  let morningSeconds = 0
  let weekendSeconds = 0
  let longest: CallRecord | null = null
  let first: CallRecord | null = null
  let rangeStart = Infinity
  let rangeEnd = -Infinity

  for (const r of inPeriod) {
    rangeStart = Math.min(rangeStart, r.timestamp)
    rangeEnd = Math.max(rangeEnd, r.timestamp)
    if (r.direction === 'blocked') {
      totals.blocked++
      continue
    }
    const s = getStats(r)
    if (isMissed(r)) {
      totals.missed++
      s.missedFrom++
      continue
    }
    if (!isConnected(r)) {
      if (r.direction === 'outgoing') {
        totals.unanswered++
        s.unansweredTo++
      }
      continue
    }

    const d = new Date(r.timestamp)
    const hour = d.getHours()
    const wd = weekdayIndex(d)
    const key = dayKey(r.timestamp)

    totals.calls++
    totals.seconds += r.duration
    durations.push(r.duration)
    if (r.direction === 'incoming') totals.incoming++
    else if (r.direction === 'outgoing') totals.outgoing++
    else totals.unknownDirection++
    if (r.duration < 60) totals.shortCalls++
    if (r.duration >= 30 * 60) totals.longCalls++

    hourCalls[hour]++
    hourSeconds[hour] += r.duration
    weekdayCalls[wd]++
    weekdaySeconds[wd] += r.duration
    monthCalls[d.getMonth()]++
    monthSeconds[d.getMonth()] += r.duration
    const dt = dayTotals.get(key) ?? { calls: 0, seconds: 0 }
    dt.calls++
    dt.seconds += r.duration
    dayTotals.set(key, dt)

    if (hour >= 22 || hour < 5) nightSeconds += r.duration
    if (hour >= 5 && hour < 9) morningSeconds += r.duration
    if (wd >= 5) weekendSeconds += r.duration

    s.calls++
    s.totalSeconds += r.duration
    if (r.direction === 'incoming') s.incoming++
    if (r.direction === 'outgoing') s.outgoing++
    if (r.duration > s.longestSeconds) {
      s.longestSeconds = r.duration
      s.longestCall = r
    }
    s.days.add(key)
    s.firstTs = Math.min(s.firstTs, r.timestamp)
    s.lastTs = Math.max(s.lastTs, r.timestamp)

    if (!longest || r.duration > longest.duration) longest = r
    if (!first || r.timestamp < first.timestamp) first = r
  }

  const contacts: ContactStats[] = []
  for (const s of perContact.values()) {
    s.activeDays = s.days.size
    s.streak = longestStreak(s.days)
    const { days: _days, ...rest } = s
    void _days
    contacts.push(rest)
  }
  contacts.sort((a, b) => b.totalSeconds - a.totalSeconds || b.calls - a.calls)
  const byKey = new Map(contacts.map((c) => [c.key, c]))

  const people = contacts.filter((c) => !c.isPrivate && c.calls > 0)
  totals.uniqueContacts = people.length
  totals.avgSeconds = totals.calls ? totals.seconds / totals.calls : 0
  totals.medianSeconds = median(durations)
  totals.activeDays = dayTotals.size

  const topByCount = [...people].sort((a, b) => b.calls - a.calls || b.totalSeconds - a.totalSeconds).slice(0, 5)
  const topByDuration = [...people].sort((a, b) => b.totalSeconds - a.totalSeconds || b.calls - a.calls).slice(0, 5)

  let busiestDay: WrappedStats['busiestDay'] = null
  for (const [day, v] of dayTotals) {
    if (!busiestDay || v.calls > busiestDay.calls || (v.calls === busiestDay.calls && v.seconds > busiestDay.seconds)) {
      busiestDay = { day, ...v }
    }
  }

  let contactStreak: WrappedStats['contactStreak'] = null
  for (const c of people) {
    if (!contactStreak || c.streak.days > contactStreak.days) contactStreak = { ...c.streak, contact: c }
  }

  let mostMissed: WrappedStats['mostMissed'] = null
  for (const c of contacts) {
    if (c.isPrivate || c.missedFrom === 0) continue
    if (!mostMissed || c.missedFrom > mostMissed.count) mostMissed = { contact: c, count: c.missedFrom }
  }

  const ref = (r: CallRecord | null): CallRef | null => (r ? { record: r, contact: byKey.get(resolve(r).key)! } : null)

  // Zeitraum in Tagen (für "fast jeden Tag"-Aussagen)
  let daysInPeriod = 0
  if (Number.isFinite(rangeStart)) {
    let allStart = Infinity
    let allEnd = -Infinity
    for (const r of allRecords) {
      if (r.timestamp < allStart) allStart = r.timestamp
      if (r.timestamp > allEnd) allEnd = r.timestamp
    }
    let start = allStart
    let end = Math.min(allEnd, now.getTime())
    if (opts.year !== null) {
      start = Math.max(new Date(opts.year, 0, 1).getTime(), allStart)
      end = Math.min(new Date(opts.year, 11, 31, 23, 59, 59).getTime(), Math.max(end, rangeEnd))
    }
    daysInPeriod = Math.max(1, Math.round((dayNumber(dayKey(end)) - dayNumber(dayKey(start)))) + 1)
  }

  const directional = totals.incoming + totals.outgoing
  const stats: Omit<WrappedStats, 'personality'> = {
    year: opts.year,
    rangeStart: Number.isFinite(rangeStart) ? rangeStart : 0,
    rangeEnd: Number.isFinite(rangeEnd) ? rangeEnd : 0,
    daysInPeriod,
    totals,
    contacts,
    topByCount,
    topByDuration,
    longestCall: ref(longest),
    firstCall: ref(first),
    hourCalls,
    hourSeconds,
    weekdayCalls,
    weekdaySeconds,
    monthCalls,
    monthSeconds,
    peakHour: argmax(hourCalls),
    peakWeekday: argmax(weekdayCalls),
    peakMonth: argmax(monthSeconds),
    busiestDay,
    longestStreak: longestStreak(dayTotals.keys()),
    contactStreak,
    mostMissed,
    nightShare: totals.seconds ? nightSeconds / totals.seconds : 0,
    morningShare: totals.seconds ? morningSeconds / totals.seconds : 0,
    weekendShare: totals.seconds ? weekendSeconds / totals.seconds : 0,
    outgoingShare: directional >= totals.calls * 0.5 && directional > 0 ? totals.outgoing / directional : NaN,
    topShare: totals.seconds && topByDuration[0] ? topByDuration[0].totalSeconds / totals.seconds : 0,
  }
  return { ...stats, personality: computePersonality(stats) }
}
