import { describe, expect, it } from 'vitest'
import { numberKey } from '../src/lib/phone'
import { pentatonic } from '../src/lib/sound'
import type { CallRecord } from '../src/lib/types'
import {
  applyContacts,
  defaultNativeYear,
  installedBrands,
  nativeToRecord,
  onlySavedRecords,
  packageFor,
  savedFromCallLog,
  yearRange,
} from '../src/native/records'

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

  describe('Kontakte', () => {
    const call = (timestamp: number, number: string, name?: string): CallRecord => ({
      timestamp,
      duration: 60,
      direction: 'incoming',
      number,
      name,
      service: 'phone',
    })
    const records = [
      call(1, '+4915111111111', 'Mutti'),
      call(2, '015111111111'), // gleiche Nummer, ohne Namen im Anrufverlauf
      call(3, '+4917033333333'), // nicht eingespeichert
      call(4, ''), // unterdrückt
      call(5, '+4930999999', 'Pizza'), // Name im Anrufverlauf, Kontakt inzwischen gelöscht
    ]

    it('übernimmt Namen und Profilbilder aus den Kontakten', () => {
      const photo = 'data:image/jpeg;base64,AAAA'
      const { records: out, info } = applyContacts(records, [{ number: '+4915111111111', contactId: 7, name: 'Mama', photo }])
      expect(out.map((r) => r.name)).toEqual(['Mama', 'Mama', undefined, undefined, 'Pizza'])
      expect([...info.saved]).toEqual([numberKey('+4915111111111')])
      expect(info.photos.get(numberKey('015111111111'))).toBe(photo)
      // Nur eingespeicherte Nummern bleiben übrig – auch in anderer Schreibweise
      expect(onlySavedRecords(out, info.saved).map((r) => r.timestamp)).toEqual([1, 2])
    })

    it('erkennt eingespeicherte Nummern ohne Kontakte-Zugriff am Namen im Anrufverlauf', () => {
      const saved = savedFromCallLog(records)
      expect(onlySavedRecords(records, saved).map((r) => r.timestamp)).toEqual([1, 2, 5])
    })
  })

  it('findet installierte Ziel-Apps', () => {
    expect(packageFor('whatsapp', ['com.whatsapp.w4b'])).toBe('com.whatsapp.w4b')
    expect(packageFor('instagram', [])).toBeUndefined()
    expect(installedBrands(['com.instagram.android', 'org.telegram.messenger'])).toEqual(['instagram', 'telegram'])
  })
})

describe('Töne', () => {
  it('bildet Stufen auf die Dur-Pentatonik ab', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10].map(pentatonic)).toEqual([0, 2, 4, 7, 9, 12, 14, 24])
    expect(pentatonic(-1)).toBe(-3)
  })
})
