import type { CallDirection, CallRecord } from './types'

/**
 * Erzeugt eine realistische, aber komplett ausgedachte Anrufliste für den Demo-Modus.
 * Deterministisch (fester Seed), damit die Demo immer gleich aussieht.
 */

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Profile {
  name?: string
  numbers: string[]
  perWeek: number
  /** Median der Gesprächsdauer in Minuten */
  minutes: number
  sigma: number
  outgoing: number
  missed: number
  /** Gewichte für 24 Stunden */
  hours: number[]
  /** Gewichte Mo–So */
  weekdays?: number[]
}

const hoursPeak = (peaks: [number, number][], base = 0.05): number[] => {
  const h = Array(24).fill(base)
  for (let i = 0; i < 7; i++) h[i] = base / 10
  for (const [hour, w] of peaks) {
    h[hour % 24] += w
    h[(hour + 23) % 24] += w * 0.45
    h[(hour + 1) % 24] += w * 0.45
  }
  return h
}

const DAYTIME = hoursPeak([[9, 1], [12, 0.8], [15, 1], [17, 0.8]])
const EVENING = hoursPeak([[18, 1], [19, 1.4], [20, 1.2]])
const LATE = hoursPeak([[21, 1], [22, 1.3], [23, 1]], 0.04)
const WEEKDAYS_ONLY = [1, 1, 1, 1, 1, 0.08, 0.03]
const WEEKEND_HEAVY = [0.6, 0.6, 0.6, 0.7, 1, 1.4, 1.6]

const FIRST = ['Hannah', 'Lukas', 'Emma', 'Noah', 'Marie', 'Elias', 'Lea', 'Finn', 'Clara', 'Jan', 'Nele', 'Moritz', 'Ida', 'Henry', 'Frieda', 'Theo', 'Greta', 'Anton', 'Lina', 'Karl']
const LAST = ['Wagner', 'Fischer', 'Klein', 'Wolf', 'Neumann', 'Schwarz', 'Zimmermann', 'Krause', 'Lange', 'Hartmann', 'Werner', 'Lehmann', 'Köhler', 'Brandt']

function mobile(rand: () => number): string {
  const prefix = ['151', '152', '157', '160', '162', '170', '171', '172', '173', '175', '176', '177', '178', '179'][Math.floor(rand() * 14)]
  let rest = ''
  for (let i = 0; i < 8; i++) rest += Math.floor(rand() * 10)
  return `+49${prefix}${rest}`
}

function buildProfiles(rand: () => number): Profile[] {
  const p: Profile[] = [
    { name: 'Mama', numbers: [mobile(rand), '+493012345678'], perWeek: 5.2, minutes: 9, sigma: 0.75, outgoing: 0.42, missed: 0.08, hours: EVENING, weekdays: [1, 1, 1, 1, 0.9, 1, 1.8] },
    { name: 'Lisa Schneider', numbers: [mobile(rand)], perWeek: 2.1, minutes: 31, sigma: 0.75, outgoing: 0.55, missed: 0.12, hours: LATE, weekdays: WEEKEND_HEAVY },
    { name: 'Jonas', numbers: [mobile(rand)], perWeek: 8.5, minutes: 3.2, sigma: 0.95, outgoing: 0.64, missed: 0.06, hours: hoursPeak([[8, 0.8], [12, 1.2], [17, 1.4], [22, 0.7]]) },
    { name: 'Papa', numbers: [mobile(rand)], perWeek: 1.3, minutes: 6, sigma: 0.7, outgoing: 0.35, missed: 0.38, hours: hoursPeak([[10, 1], [18, 1]]) },
    { name: 'Oma Gerda', numbers: ['+4940987654321'], perWeek: 1, minutes: 24, sigma: 0.5, outgoing: 0.75, missed: 0.1, hours: hoursPeak([[15, 1], [16, 1]]), weekdays: [0.3, 0.3, 0.4, 0.3, 0.3, 0.8, 3] },
    { name: 'Sophie', numbers: [mobile(rand)], perWeek: 1.6, minutes: 14, sigma: 0.8, outgoing: 0.5, missed: 0.15, hours: EVENING },
    { name: 'Max Weber', numbers: [mobile(rand)], perWeek: 1.2, minutes: 13, sigma: 0.8, outgoing: 0.5, missed: 0.15, hours: LATE, weekdays: WEEKEND_HEAVY },
    { name: 'Tim (Arbeit)', numbers: [mobile(rand)], perWeek: 2.6, minutes: 4.5, sigma: 0.8, outgoing: 0.5, missed: 0.2, hours: DAYTIME, weekdays: WEEKDAYS_ONLY },
    { name: 'Frau Krüger', numbers: ['+498941234567'], perWeek: 0.6, minutes: 7, sigma: 0.6, outgoing: 0.3, missed: 0.25, hours: DAYTIME, weekdays: WEEKDAYS_ONLY },
    { name: 'Ben', numbers: [mobile(rand)], perWeek: 0.6, minutes: 18, sigma: 0.8, outgoing: 0.5, missed: 0.2, hours: EVENING, weekdays: WEEKEND_HEAVY },
    { name: 'Anna Becker', numbers: [mobile(rand)], perWeek: 0.55, minutes: 11, sigma: 0.8, outgoing: 0.45, missed: 0.2, hours: EVENING },
    { name: 'Leon', numbers: [mobile(rand)], perWeek: 0.45, minutes: 6, sigma: 0.8, outgoing: 0.6, missed: 0.2, hours: EVENING },
    { name: 'Tante Ingrid', numbers: ['+492219876543'], perWeek: 0.25, minutes: 21, sigma: 0.6, outgoing: 0.3, missed: 0.25, hours: hoursPeak([[11, 1], [17, 1]]) },
    { name: 'Mia', numbers: [mobile(rand)], perWeek: 0.5, minutes: 9, sigma: 0.8, outgoing: 0.5, missed: 0.2, hours: EVENING },
    { name: 'Felix', numbers: [mobile(rand)], perWeek: 0.4, minutes: 7, sigma: 0.8, outgoing: 0.5, missed: 0.2, hours: EVENING },
    { name: 'Laura Hoffmann', numbers: [mobile(rand)], perWeek: 0.35, minutes: 12, sigma: 0.8, outgoing: 0.5, missed: 0.2, hours: EVENING },
    { name: 'Pizzeria Da Mario', numbers: ['+49304455667'], perWeek: 0.3, minutes: 1.4, sigma: 0.4, outgoing: 1, missed: 0, hours: hoursPeak([[19, 1], [20, 0.6]]), weekdays: [0.3, 0.3, 0.3, 0.4, 1.5, 1.8, 1.2] },
    { name: 'Dr. Yilmaz (Hausarzt)', numbers: ['+49306677889'], perWeek: 0.15, minutes: 2.2, sigma: 0.5, outgoing: 0.85, missed: 0.1, hours: hoursPeak([[8, 1], [9, 1]]), weekdays: WEEKDAYS_ONLY },
    { name: 'Herr Braun (Vermieter)', numbers: [mobile(rand)], perWeek: 0.1, minutes: 5, sigma: 0.6, outgoing: 0.4, missed: 0.3, hours: DAYTIME, weekdays: WEEKDAYS_ONLY },
  ]
  for (let i = 0; i < 22; i++) {
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`
    p.push({ name, numbers: [mobile(rand)], perWeek: 0.04 + rand() * 0.22, minutes: 3 + rand() * 12, sigma: 0.8, outgoing: 0.5, missed: 0.2, hours: rand() > 0.5 ? EVENING : DAYTIME })
  }
  // Unbekannte Nummern (Werbung, Umfragen …) – meist verpasst oder abgelehnt
  for (let i = 0; i < 12; i++) {
    p.push({ numbers: [i % 3 === 0 ? `+4921${Math.floor(rand() * 1e8)}` : mobile(rand)], perWeek: 0.05 + rand() * 0.08, minutes: 0.8, sigma: 0.5, outgoing: 0, missed: 0.8, hours: DAYTIME, weekdays: WEEKDAYS_ONLY })
  }
  // Unterdrückte Nummer
  p.push({ numbers: [''], perWeek: 0.12, minutes: 2, sigma: 0.6, outgoing: 0, missed: 0.6, hours: DAYTIME })
  return p
}

const SEASON = [1, 0.95, 1, 1, 1, 0.95, 0.85, 0.85, 1, 1, 1.05, 1.3]

export function generateDemoRecords(now = new Date(), seed = 2026): CallRecord[] {
  const rand = mulberry32(seed)
  const gauss = () => {
    const u = 1 - rand()
    const v = rand()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }
  const poisson = (lambda: number) => {
    const L = Math.exp(-lambda)
    let k = 0
    let p = 1
    do {
      k++
      p *= rand()
    } while (p > L)
    return k - 1
  }
  const pickWeighted = (weights: number[]) => {
    const total = weights.reduce((a, b) => a + b, 0)
    let r = rand() * total
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i]
      if (r <= 0) return i
    }
    return weights.length - 1
  }

  const profiles = buildProfiles(rand)
  const records: CallRecord[] = []
  const year = now.getFullYear()
  const start = new Date(year - 1, 0, 1)
  const endTs = now.getTime()

  const push = (p: Profile, ts: number, direction: CallDirection, duration: number) => {
    if (ts > endTs) return
    const number = p.numbers.length > 1 && rand() < 0.25 ? p.numbers[1] : p.numbers[0]
    records.push({ timestamp: ts, duration: Math.round(duration), direction, number, name: p.name, service: 'phone' })
  }

  const call = (p: Profile, ts: number, forcedDuration?: number, forcedDir?: CallDirection) => {
    const outgoing = forcedDir ? forcedDir === 'outgoing' : rand() < p.outgoing
    const duration = forcedDuration ?? Math.min(2.2 * 3600, Math.max(6, p.minutes * 60 * Math.exp(p.sigma * gauss())))
    if (!outgoing) {
      if (!forcedDir && rand() < p.missed) {
        push(p, ts, rand() < 0.18 ? 'rejected' : 'missed', 0)
        return
      }
      push(p, ts, 'incoming', duration)
    } else {
      if (!forcedDir && rand() < 0.1) {
        push(p, ts, 'outgoing', 0)
        return
      }
      push(p, ts, 'outgoing', duration)
    }
  }

  for (let d = new Date(start); d.getTime() <= endTs; d.setDate(d.getDate() + 1)) {
    const wd = (d.getDay() + 6) % 7
    const season = SEASON[d.getMonth()]
    for (const p of profiles) {
      const lambda = (p.perWeek / 7) * (p.weekdays ? (p.weekdays[wd] * 7) / p.weekdays.reduce((a, b) => a + b, 0) : 1) * season
      const n = poisson(lambda)
      for (let i = 0; i < n; i++) {
        const hour = pickWeighted(p.hours)
        const ts = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, Math.floor(rand() * 60), Math.floor(rand() * 60)).getTime()
        call(p, ts)
      }
    }
  }

  const byName = (name: string) => profiles.find((p) => p.name === name)!
  for (const y of [year - 1, year]) {
    // Silvester-Anrufe kurz nach Mitternacht
    call(byName('Mama'), new Date(y, 0, 1, 0, 4, 12).getTime(), 7 * 60 + 41, 'outgoing')
    call(byName('Lisa Schneider'), new Date(y, 0, 1, 0, 19, 3).getTime(), 23 * 60 + 5, 'incoming')
    // Geburtstag: alle rufen an
    const birthday = ['Mama', 'Papa', 'Oma Gerda', 'Sophie', 'Lisa Schneider', 'Max Weber', 'Tante Ingrid', 'Ben', 'Anna Becker', 'Jonas', 'Mia', 'Leon']
    birthday.forEach((name, i) => {
      const ts = new Date(y, 5, 12, 8 + i, Math.floor(rand() * 50), 0).getTime()
      call(byName(name), ts, 120 + rand() * 900, i === 9 ? 'outgoing' : 'incoming')
    })
    // Heiligabend
    for (const [i, name] of ['Oma Gerda', 'Tante Ingrid', 'Papa', 'Sophie'].entries()) {
      call(byName(name), new Date(y, 11, 24, 15 + i, 10, 0).getTime(), 600 + rand() * 900)
    }
  }
  // Das Rekord-Gespräch des Jahres
  call(byName('Lisa Schneider'), new Date(year, 1, 14, 22, 41, 7).getTime(), 3 * 3600 + 12 * 60 + 45, 'incoming')
  call(byName('Lisa Schneider'), new Date(year - 1, 8, 3, 21, 12, 0).getTime(), 2 * 3600 + 47 * 60 + 3, 'outgoing')

  return records.sort((a, b) => a.timestamp - b.timestamp)
}
