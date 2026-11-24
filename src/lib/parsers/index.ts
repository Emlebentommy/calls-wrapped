import type { SqlJsStatic } from 'sql.js'
import type { CallRecord, ImportResult } from '../types'
import { numberKey } from '../phone'
import { looksLikeAndroidCallsXml, looksLikeAndroidSmsXml, parseAndroidXml } from './androidXml'
import { parseCsv, parseJson } from './csv'
import { isSqlite, isWal, parseSqliteDatabase } from './sqlite'
import { decodeText } from './text'
import { looksLikeVcard, parseVcard } from './vcard'

export interface InputFile {
  name: string
  bytes: Uint8Array
}

export interface ImportSummary {
  records: CallRecord[]
  sources: string[]
  warnings: string[]
  /** Anzahl der Anrufe, die über eine vCard einen Namen bekommen haben. */
  namesFromContacts: number
  duplicatesRemoved: number
}

/** Erkennt das Format einer Textdatei und parst sie. */
export function parseTextFile(name: string, text: string): ImportResult {
  const trimmed = text.trimStart()
  if (looksLikeVcard(trimmed)) {
    return { records: [], source: 'vcard', sourceLabel: 'Kontakte (vCard)', warnings: [], contacts: parseVcard(text) }
  }
  if (trimmed.startsWith('<')) {
    if (looksLikeAndroidSmsXml(trimmed)) {
      throw new Error('Das ist ein SMS-Backup. Bitte wähle die Anruf-Datei (sie beginnt mit „calls-“).')
    }
    if (looksLikeAndroidCallsXml(trimmed)) return parseAndroidXml(text)
    throw new Error('Unbekanntes XML-Format. Unterstützt wird das Anruf-Backup von „SMS Backup & Restore“.')
  }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return parseJson(trimmed)
  if (/\.(xml)$/i.test(name)) throw new Error('Die XML-Datei enthält keine Anrufe.')
  return parseCsv(text)
}

function dedupeKey(r: CallRecord): string {
  return `${Math.floor(r.timestamp / 1000)}|${numberKey(r.number)}|${r.duration}`
}

export async function importFiles(
  files: InputFile[],
  loadSql: () => Promise<SqlJsStatic>,
): Promise<ImportSummary> {
  const warnings: string[] = []
  const sources: string[] = []
  const results: ImportResult[] = []
  const contacts = new Map<string, string>()

  const dbs = files.filter((f) => isSqlite(f.bytes))
  const wals = files.filter((f) => isWal(f.bytes))
  const others = files.filter((f) => !isSqlite(f.bytes) && !isWal(f.bytes))

  for (const db of dbs) {
    const wal =
      wals.find((w) => w.name.replace(/-wal$/i, '') === db.name) ?? (dbs.length === 1 && wals.length === 1 ? wals[0] : undefined)
    try {
      const SQL = await loadSql()
      const res = parseSqliteDatabase(SQL, db.bytes, wal?.bytes)
      results.push(res)
      warnings.push(...res.warnings.map((w) => `„${db.name}“: ${w}`))
    } catch (e) {
      warnings.push(`„${db.name}“: ${(e as Error).message}`)
    }
  }
  if (wals.length > 0 && dbs.length === 0) {
    warnings.push('Eine „-wal“-Datei allein reicht nicht – bitte wähle auch die zugehörige Hauptdatei (z. B. CallHistory.storedata).')
  }

  for (const f of others) {
    if (/-shm$/i.test(f.name)) continue
    try {
      const res = parseTextFile(f.name, decodeText(f.bytes))
      if (res.contacts) {
        for (const [k, v] of res.contacts) contacts.set(k, v)
        sources.push(`${res.sourceLabel} (${res.contacts.size} Nummern)`)
        continue
      }
      results.push(res)
      warnings.push(...res.warnings.map((w) => `„${f.name}“: ${w}`))
    } catch (e) {
      warnings.push(`„${f.name}“: ${(e as Error).message}`)
    }
  }

  const seen = new Set<string>()
  const records: CallRecord[] = []
  let duplicates = 0
  for (const res of results) {
    if (res.records.length > 0) sources.push(`${res.sourceLabel} (${res.records.length} Einträge)`)
    for (const r of res.records) {
      const key = dedupeKey(r)
      if (seen.has(key)) {
        duplicates++
        continue
      }
      seen.add(key)
      records.push(r)
    }
  }

  let namesFromContacts = 0
  if (contacts.size > 0) {
    for (const r of records) {
      if (r.name) continue
      const name = contacts.get(numberKey(r.number))
      if (name) {
        r.name = name
        namesFromContacts++
      }
    }
  }

  records.sort((a, b) => a.timestamp - b.timestamp)

  if (records.length === 0) {
    const reason = warnings.length ? warnings.join('\n') : 'In den Dateien wurden keine Anrufe gefunden.'
    throw new Error(reason)
  }

  return { records, sources, warnings, namesFromContacts, duplicatesRemoved: duplicates }
}
