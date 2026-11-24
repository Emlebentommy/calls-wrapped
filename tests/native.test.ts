import { describe, expect, it } from 'vitest'
import { defaultNativeYear, installedBrands, nativeToRecord, packageFor, yearRange } from '../src/native/records'

describe('Android-Anbindung', () => {
  it('wandelt Einträge des Anrufverlaufs um', () => {
    expect(nativeToRecord({ date: 1767225600000, duration: 125.4, type: 2, number: ' +4915111111111 ', name: 'Mama', presentation: 1 })).toEqual({
      timestamp: 1767225600000,
      duration: 125,
      direction: 'outgoing',
      number: '+4915111111111',
      name: 'Mama',
      service: 'phone',
    })
    // Unterdrückte Nummer, Platzhalter-Name, verpasst
    expect(nativeToRecord({ date: 1, duration: 0, type: 3, number: '-2', name: '(Unknown)', presentation: 2 })).toMatchObject({
      direction: 'missed',
      number: '',
      name: undefined,
    })
    // Auf anderem Gerät angenommen / blockiert
    expect(nativeToRecord({ date: 1, duration: 30, type: 7, number: '1' }).direction).toBe('incoming')
    expect(nativeToRecord({ date: 1, duration: 0, type: 6, number: '1' }).direction).toBe('blocked')
  })

  it('fragt genau ein Kalenderjahr ab', () => {
    const { from, to } = yearRange(2026)
    expect(new Date(from)).toEqual(new Date(2026, 0, 1))
    expect(new Date(to)).toEqual(new Date(2027, 0, 1))
  })

  it('zeigt im Januar das Vorjahr, sonst das laufende Jahr', () => {
    expect(defaultNativeYear(new Date(2027, 0, 15))).toBe(2026)
    expect(defaultNativeYear(new Date(2026, 10, 24))).toBe(2026)
  })

  it('findet installierte Ziel-Apps', () => {
    expect(packageFor('whatsapp', ['com.whatsapp.w4b'])).toBe('com.whatsapp.w4b')
    expect(packageFor('instagram', [])).toBeUndefined()
    expect(installedBrands(['com.instagram.android', 'org.telegram.messenger'])).toEqual(['instagram', 'telegram'])
  })
})
