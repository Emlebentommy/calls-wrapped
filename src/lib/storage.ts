import { del, get, set } from 'idb-keyval'
import type { CallRecord, Dataset } from './types'

/**
 * Speichert die importierten Daten ausschließlich lokal im Browser (IndexedDB),
 * damit man beim nächsten Öffnen nicht neu importieren muss.
 */

const KEY = 'calls-wrapped:dataset:v1'
const PREFS = 'calls-wrapped:prefs:v1'

export interface Prefs {
  renames: Record<string, string>
  hidden: string[]
  anonymize: boolean
  /** App: nur Anrufe mit eingespeicherten Kontakten auswerten */
  onlySaved: boolean
}

export const defaultPrefs = (): Prefs => ({ renames: {}, hidden: [], anonymize: false, onlySaved: true })

interface StoredDataset {
  version: 1
  sources: string[]
  importedAt: number
  isDemo: boolean
  /** Kompakt: [timestamp, duration, direction, number, name, service] */
  rows: [number, number, string, string, string | null, string | null][]
}

export async function saveDataset(ds: Dataset): Promise<void> {
  const stored: StoredDataset = {
    version: 1,
    sources: ds.sources,
    importedAt: ds.importedAt,
    isDemo: ds.isDemo,
    rows: ds.records.map((r) => [r.timestamp, r.duration, r.direction, r.number, r.name ?? null, r.service ?? null]),
  }
  try {
    await set(KEY, stored)
  } catch {
    /* z. B. privater Modus – dann eben ohne Speichern */
  }
}

export async function loadDataset(): Promise<Dataset | null> {
  try {
    const stored = (await get(KEY)) as StoredDataset | undefined
    if (!stored || stored.version !== 1) return null
    const records: CallRecord[] = stored.rows.map(([timestamp, duration, direction, number, name, service]) => ({
      timestamp,
      duration,
      direction: direction as CallRecord['direction'],
      number,
      name: name ?? undefined,
      service: service ?? undefined,
    }))
    return { records, sources: stored.sources, importedAt: stored.importedAt, isDemo: stored.isDemo }
  } catch {
    return null
  }
}

export async function savePrefs(p: Prefs): Promise<void> {
  try {
    await set(PREFS, p)
  } catch {
    /* ignorieren */
  }
}

export async function loadPrefs(): Promise<Prefs> {
  try {
    return { ...defaultPrefs(), ...((await get(PREFS)) as Partial<Prefs> | undefined) }
  } catch {
    return defaultPrefs()
  }
}

export async function clearAll(): Promise<void> {
  try {
    await del(KEY)
    await del(PREFS)
  } catch {
    /* ignorieren */
  }
}
