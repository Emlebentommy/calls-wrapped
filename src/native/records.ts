import type { BrandId } from '../components/icons'
import { androidTypeToDirection } from '../lib/parsers/androidXml'
import { cleanName, numberKey } from '../lib/phone'
import type { CallRecord } from '../lib/types'
import type { NativeCall, NativeContact } from './plugin'

/** Zeitraum eines Kalenderjahres in Ortszeit: [1. Januar, 1. Januar des Folgejahres) */
export function yearRange(year: number): { from: number; to: number } {
  return { from: new Date(year, 0, 1).getTime(), to: new Date(year + 1, 0, 1).getTime() }
}

/** Welches Jahr zuerst gezeigt wird: das laufende – außer ganz am Jahresanfang. */
export function defaultNativeYear(now = new Date()): number {
  return now.getMonth() >= 1 ? now.getFullYear() : now.getFullYear() - 1
}

export function nativeToRecord(c: NativeCall): CallRecord {
  const hidden = c.presentation !== undefined && c.presentation !== 1
  return {
    timestamp: c.date,
    duration: Math.max(0, Math.round(c.duration || 0)),
    direction: androidTypeToDirection(c.type),
    number: hidden ? '' : (c.number ?? '').trim(),
    name: cleanName(c.name),
    service: 'phone',
  }
}

export interface ContactInfo {
  /** Nummern-Schlüssel, die als Kontakt gespeichert sind */
  saved: Set<string>
  /** Nummern-Schlüssel → Profilbild (data:-URL) */
  photos: Map<string, string>
}

/**
 * Übernimmt Namen aus den Kontakten (genauer als der im Anrufverlauf
 * zwischengespeicherte Name) und merkt sich gespeicherte Nummern und Profilbilder.
 */
export function applyContacts(records: CallRecord[], contacts: NativeContact[]): { records: CallRecord[]; info: ContactInfo } {
  const byKey = new Map<string, NativeContact>()
  for (const c of contacts) byKey.set(numberKey(c.number), c)
  const info: ContactInfo = { saved: new Set(byKey.keys()), photos: new Map() }
  for (const [k, c] of byKey) if (c.photo) info.photos.set(k, c.photo)
  const out = records.map((r) => {
    const c = byKey.get(numberKey(r.number))
    return c?.name ? { ...r, name: c.name } : r
  })
  return { records: out, info }
}

/** Gespeicherte Nummern ohne Kontakte-Zugriff: alles, was im Anrufverlauf einen Namen hat. */
export function savedFromCallLog(records: CallRecord[]): Set<string> {
  const saved = new Set<string>()
  for (const r of records) if (r.name && r.number) saved.add(numberKey(r.number))
  return saved
}

/** „Nur eingespeicherte Kontakte“: Anrufe unbekannter Nummern komplett herausnehmen. */
export function onlySavedRecords(records: CallRecord[], saved: Set<string>): CallRecord[] {
  return records.filter((r) => r.number && saved.has(numberKey(r.number)))
}

/** Paketnamen der Apps, an die direkt geteilt werden kann (erste installierte gewinnt). */
export const BRAND_PACKAGES: Record<BrandId, string[]> = {
  instagram: ['com.instagram.android'],
  whatsapp: ['com.whatsapp', 'com.whatsapp.w4b'],
  tiktok: ['com.zhiliaoapp.musically', 'com.ss.android.ugc.trill'],
  snapchat: ['com.snapchat.android'],
  facebook: ['com.facebook.katana'],
  x: ['com.twitter.android'],
  telegram: ['org.telegram.messenger'],
}

export function packageFor(brand: BrandId, installed: string[]): string | undefined {
  return BRAND_PACKAGES[brand].find((p) => installed.includes(p))
}

export function installedBrands(installed: string[]): BrandId[] {
  return (Object.keys(BRAND_PACKAGES) as BrandId[]).filter((b) => packageFor(b, installed))
}
