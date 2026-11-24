import { describe, expect, it } from 'vitest'
import { generateDemoRecords } from '../src/lib/demo'
import { formatClock, formatDuration } from '../src/lib/format'
import { minuteComparisons, continuousTime } from '../src/lib/funfacts'
import { anonymizeName, formatNumber, initials, maskNumber, numberKey } from '../src/lib/phone'
import { availableYears, computeStats, defaultYear, longestStreak } from '../src/lib/stats'
import { rec } from './helpers'

describe('Telefonnummern', () => {
  it('erkennt die gleiche Nummer in verschiedenen Schreibweisen', () => {
    const k = numberKey('+49 151 12345678')
    expect(numberKey('015112345678')).toBe(k)
    expect(numberKey('0049-151-12345678')).toBe(k)
    expect(numberKey('(0151) 123 456 78')).toBe(k)
    expect(numberKey('')).toBe('private')
    expect(numberKey('-2')).toBe('private')
  })

  it('formatiert, maskiert und kürzt', () => {
    expect(formatNumber('+4915112345678')).toBe('+49 151 1234 5678')
    expect(formatNumber('015112345678')).toBe('+49 151 1234 5678')
    expect(maskNumber('+4915112345678')).toBe('+49 151 •••• ••78')
    expect(initials('Lisa Müller')).toBe('LM')
    expect(initials('Mama')).toBe('MA')
    expect(anonymizeName('Lisa Müller')).toBe('L. M.')
  })
})

describe('Statistik', () => {
  const records = [
    // Mama mit zwei Nummern – soll eine Person sein
    rec('2026-01-01T00:05:00', 600, 'outgoing', '+4915111111111', 'Mama'),
    rec('2026-01-02T19:00:00', 300, 'incoming', '015111111111'),
    rec('2026-01-03T19:00:00', 120, 'incoming', '+49301111111', 'Mama'),
    rec('2026-01-04T19:00:00', 60, 'outgoing', '+4915111111111', 'Mama'),
    rec('2026-01-06T19:00:00', 0, 'missed', '+4915111111111', 'Mama'),
    // Lisa: wenige, aber lange Gespräche
    rec('2026-02-14T22:41:00', 11565, 'incoming', '+4915222222222', 'Lisa'),
    rec('2026-03-01T22:00:00', 1800, 'outgoing', '+4915222222222', 'Lisa'),
    // Unbekannt & unterdrückt
    rec('2026-03-02T10:00:00', 30, 'incoming', '+4917033333333'),
    rec('2026-03-03T10:00:00', 0, 'missed', ''),
    rec('2026-03-04T10:00:00', 0, 'outgoing', '+4915222222222', 'Lisa'),
    rec('2026-03-05T10:00:00', 0, 'blocked', '+4917099999999'),
    // Vorjahr
    rec('2025-06-01T12:00:00', 100, 'outgoing', '+4915111111111', 'Mama'),
  ]

  const s = computeStats(records, { year: 2026, now: new Date('2026-11-24T12:00:00') })

  it('zählt Gespräche, Minuten und Richtungen', () => {
    expect(s.totals.calls).toBe(7)
    expect(s.totals.seconds).toBe(600 + 300 + 120 + 60 + 11565 + 1800 + 30)
    expect(s.totals.incoming).toBe(4)
    expect(s.totals.outgoing).toBe(3)
    expect(s.totals.missed).toBe(2)
    expect(s.totals.unanswered).toBe(1)
    expect(s.totals.blocked).toBe(1)
    expect(s.totals.uniqueContacts).toBe(3)
  })

  it('führt Nummern einer Person zusammen und ermittelt die Tops', () => {
    expect(s.topByCount[0].name).toBe('Mama')
    expect(s.topByCount[0].calls).toBe(4)
    expect(s.topByCount[0].missedFrom).toBe(1)
    expect(s.topByDuration[0].name).toBe('Lisa')
    expect(s.topByDuration[0].unansweredTo).toBe(1)
    expect(s.topByDuration.find((c) => !c.hasName)?.name).toBe('+49 170 3333 3333')
  })

  it('findet das längste Gespräch, den ersten Anruf und Serien', () => {
    expect(s.longestCall?.record.duration).toBe(11565)
    expect(s.longestCall?.contact.name).toBe('Lisa')
    expect(s.firstCall?.contact.name).toBe('Mama')
    expect(s.contactStreak).toMatchObject({ days: 4, start: '2026-01-01', end: '2026-01-04' })
    expect(s.contactStreak?.contact.name).toBe('Mama')
    expect(s.busiestDay?.day).toBe('2026-02-14')
    expect(s.mostMissed?.contact.name).toBe('Mama')
    expect(s.peakHour).toBe(19)
  })

  it('kennt verfügbare Jahre und wählt ein sinnvolles Standardjahr', () => {
    const years = availableYears(records)
    expect(years.map((y) => y.year)).toEqual([2026, 2025])
    expect(defaultYear([{ year: 2026, calls: 500, seconds: 1 }, { year: 2025, calls: 900, seconds: 1 }], new Date('2026-11-24'))).toBe(2026)
    expect(defaultYear([{ year: 2026, calls: 40, seconds: 1 }, { year: 2025, calls: 900, seconds: 1 }], new Date('2026-01-10'))).toBe(2025)
    expect(defaultYear([], new Date())).toBeNull()
  })

  it('kommt mit leeren Zeiträumen klar', () => {
    const empty = computeStats(records, { year: 2020 })
    expect(empty.totals.calls).toBe(0)
    expect(empty.longestCall).toBeNull()
    expect(empty.topByCount).toEqual([])
    expect(empty.personality.id).toBeTruthy()
  })

  it('berücksichtigt Umbenennungen und ausgeblendete Kontakte', () => {
    const renamed = computeStats(records, { year: 2026, renames: { [numberKey('+4917033333333')]: 'Paketbote' }, hidden: ['c:lisa'] })
    expect(renamed.topByDuration.map((c) => c.name)).toEqual(['Mama', 'Paketbote'])
  })

  it('zeigt Profilbilder aus den Kontakten', () => {
    const photo = 'data:image/jpeg;base64,AAAA'
    // Foto hängt am Festnetz – gilt trotzdem für die ganze Person
    const st = computeStats(records, { year: 2026, now: new Date('2026-11-24T12:00:00'), photos: new Map([[numberKey('+49301111111'), photo]]) })
    expect(st.contacts.find((c) => c.name === 'Mama')?.photo).toBe(photo)
    expect(st.contacts.find((c) => c.name === 'Lisa')?.photo).toBeUndefined()
    expect(s.contacts.find((c) => c.name === 'Mama')?.photo).toBeUndefined()
  })

  it('berechnet die längste Serie über Monatsgrenzen', () => {
    expect(longestStreak(['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-03']).days).toBe(3)
    expect(longestStreak([]).days).toBe(0)
  })
})

describe('Formatierung & Fun Facts', () => {
  it('formatiert Dauern', () => {
    expect(formatDuration(11565)).toBe('3 Std. 12 Min.')
    expect(formatDuration(125)).toBe('2 Min. 5 Sek.')
    expect(formatDuration(45)).toBe('45 Sek.')
    expect(formatClock(11565)).toBe('3:12:45')
    expect(formatDuration(3600, { long: true })).toBe('1 Stunde')
  })

  it('liefert passende Vergleiche', () => {
    const facts = minuteComparisons(60 * 6000)
    expect(facts.length).toBe(2)
    expect(continuousTime(60 * 6000)).toBe('4 Tage und 4 Stunden am Stück')
  })
})

describe('Demo-Daten', () => {
  it('ergeben eine glaubwürdige Statistik', () => {
    const now = new Date('2026-11-24T18:00:00')
    const demo = generateDemoRecords(now)
    const s = computeStats(demo, { year: 2026, now })
    expect(s.totals.calls).toBeGreaterThan(500)
    expect(s.longestCall?.contact.name).toBe('Lisa Schneider')
    expect(s.longestCall?.record.duration).toBe(11565)
    expect(s.topByCount[0].name).toBe('Jonas')
    expect(s.topByDuration[0].name).toBe('Lisa Schneider')
    expect(s.busiestDay?.day).toBe('2026-06-12')
    expect(demo.every((r) => r.timestamp <= now.getTime())).toBe(true)
    // Deterministisch
    expect(generateDemoRecords(now).length).toBe(demo.length)
  })
})
