import type { Database, SqlJsStatic, SqlValue } from 'sql.js'
import type { CallDirection, CallRecord, ImportResult } from '../types'
import { cleanName } from '../phone'
import { androidTypeToDirection } from './androidXml'

/**
 * Import von SQLite-Anrufdatenbanken:
 *  - iPhone/Mac: CallHistory.storedata (Tabelle ZCALLRECORD)
 *  - Android:    calllog.db / contacts2.db (Tabelle calls)
 *
 * Core-Data-Datenbanken laufen im WAL-Modus: neue Einträge liegen oft noch in
 * der Datei „CallHistory.storedata-wal“. Wird sie mit ausgewählt, spielen wir
 * die bestätigten Transaktionen selbst in die Hauptdatei ein.
 */

const SQLITE_MAGIC = 'SQLite format 3\u0000'

export function isSqlite(bytes: Uint8Array): boolean {
  if (bytes.length < 100) return false
  for (let i = 0; i < SQLITE_MAGIC.length; i++) {
    if (bytes[i] !== SQLITE_MAGIC.charCodeAt(i)) return false
  }
  return true
}

export function isWal(bytes: Uint8Array): boolean {
  if (bytes.length < 32) return false
  const magic = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0)
  return magic === 0x377f0682 || magic === 0x377f0683
}

function walChecksum(
  dv: DataView,
  offset: number,
  length: number,
  bigEndian: boolean,
  s0: number,
  s1: number,
): [number, number] {
  for (let i = offset; i < offset + length; i += 8) {
    s0 = (s0 + dv.getUint32(i, !bigEndian) + s1) >>> 0
    s1 = (s1 + dv.getUint32(i + 4, !bigEndian) + s0) >>> 0
  }
  return [s0, s1]
}

/**
 * Spielt alle gültigen, bestätigten Frames einer WAL-Datei in die Datenbank ein
 * (entspricht einem Checkpoint). Gibt eine neue Byte-Kopie zurück.
 */
export function applyWal(db: Uint8Array, wal: Uint8Array): { bytes: Uint8Array; frames: number } {
  if (!isWal(wal)) return { bytes: db, frames: 0 }
  const dv = new DataView(wal.buffer, wal.byteOffset, wal.byteLength)
  const bigEndian = (dv.getUint32(0) & 1) === 1
  const pageSize = dv.getUint32(8)
  const salt1 = dv.getUint32(16)
  const salt2 = dv.getUint32(20)
  let [c0, c1] = walChecksum(dv, 0, 24, bigEndian, 0, 0)
  if (c0 !== dv.getUint32(24) || c1 !== dv.getUint32(28)) return { bytes: db, frames: 0 }

  const frameSize = 24 + pageSize
  const committed = new Map<number, Uint8Array>()
  let pending = new Map<number, Uint8Array>()
  let dbPages = 0
  let frames = 0
  for (let off = 32; off + frameSize <= wal.length; off += frameSize) {
    if (dv.getUint32(off + 8) !== salt1 || dv.getUint32(off + 12) !== salt2) break
    ;[c0, c1] = walChecksum(dv, off, 8, bigEndian, c0, c1)
    ;[c0, c1] = walChecksum(dv, off + 24, pageSize, bigEndian, c0, c1)
    if (c0 !== dv.getUint32(off + 16) || c1 !== dv.getUint32(off + 20)) break
    const pgno = dv.getUint32(off)
    pending.set(pgno, wal.subarray(off + 24, off + 24 + pageSize))
    const commitSize = dv.getUint32(off + 4)
    if (commitSize > 0) {
      for (const [p, data] of pending) committed.set(p, data)
      frames += pending.size
      pending = new Map()
      dbPages = commitSize
    }
  }
  if (committed.size === 0) return { bytes: db, frames: 0 }

  const out = new Uint8Array(dbPages * pageSize)
  out.set(db.subarray(0, Math.min(db.length, out.length)))
  for (const [p, data] of committed) {
    if (p <= dbPages) out.set(data, (p - 1) * pageSize)
  }
  return { bytes: out, frames }
}

/** Stellt den Header auf „Rollback-Journal“ um, damit sql.js die Datei ohne WAL öffnet. */
function disableWalFlag(bytes: Uint8Array): Uint8Array {
  const copy = bytes.slice()
  copy[18] = 1
  copy[19] = 1
  return copy
}

const APPLE_EPOCH_OFFSET = 978307200 // Sekunden zwischen 1970-01-01 und 2001-01-01

function asText(v: SqlValue | undefined): string {
  if (v == null) return ''
  if (v instanceof Uint8Array) return new TextDecoder().decode(v).replace(/\0/g, '')
  return String(v)
}

function asNumber(v: SqlValue | undefined): number {
  if (v == null) return 0
  if (typeof v === 'number') return v
  const n = Number(asText(v))
  return Number.isFinite(n) ? n : 0
}

function tableColumns(db: Database, table: string): Set<string> {
  const res = db.exec(`PRAGMA table_info(${table})`)
  return new Set((res[0]?.values ?? []).map((r) => String(r[1]).toUpperCase()))
}

function tables(db: Database): Set<string> {
  const res = db.exec(`SELECT name FROM sqlite_master WHERE type='table'`)
  return new Set((res[0]?.values ?? []).map((r) => String(r[0]).toUpperCase()))
}

function serviceFromApple(callType: number, provider: string): string {
  const p = provider.toLowerCase()
  if (p.includes('whatsapp')) return 'whatsapp'
  if (p.includes('telegram')) return 'telegram'
  if (p.includes('signal')) return 'signal'
  if (p.includes('skype')) return 'skype'
  if (p.includes('facetime') || callType === 8 || callType === 16) return 'facetime'
  if (p && !p.includes('telephony')) return p.split('.').pop() ?? 'phone'
  return 'phone'
}

function readApple(db: Database): CallRecord[] {
  const cols = tableColumns(db, 'ZCALLRECORD')
  const pick = (c: string) => (cols.has(c) ? c : 'NULL')
  const sql = `SELECT ${pick('ZDATE')}, ${pick('ZDURATION')}, ${pick('ZORIGINATED')}, ${pick('ZANSWERED')},
      ${pick('ZADDRESS')}, ${pick('ZNAME')}, ${pick('ZCALLTYPE')}, ${pick('ZSERVICE_PROVIDER')}
    FROM ZCALLRECORD`
  const res = db.exec(sql)
  const out: CallRecord[] = []
  for (const row of res[0]?.values ?? []) {
    const [date, duration, originated, answered, address, name, callType, provider] = row
    const ts = (asNumber(date) + APPLE_EPOCH_OFFSET) * 1000
    if (!Number.isFinite(ts) || asNumber(date) === 0) continue
    const dur = Math.max(0, Math.round(asNumber(duration)))
    let direction: CallDirection
    if (asNumber(originated) === 1) direction = 'outgoing'
    else if (asNumber(answered) === 1 || dur > 0) direction = 'incoming'
    else direction = 'missed'
    out.push({
      timestamp: Math.round(ts),
      duration: dur,
      direction,
      number: asText(address).trim(),
      name: cleanName(asText(name)),
      service: serviceFromApple(asNumber(callType), asText(provider)),
    })
  }
  return out
}

function readAndroid(db: Database): CallRecord[] {
  const cols = tableColumns(db, 'CALLS')
  const pick = (c: string) => (cols.has(c.toUpperCase()) ? c : 'NULL')
  const res = db.exec(
    `SELECT ${pick('date')}, ${pick('duration')}, ${pick('type')}, ${pick('number')}, ${pick('name')}, ${pick('presentation')} FROM calls`,
  )
  const out: CallRecord[] = []
  for (const row of res[0]?.values ?? []) {
    const [date, duration, type, number, name, presentation] = row
    const ts = asNumber(date)
    if (!ts) continue
    const hidden = presentation != null && asNumber(presentation) !== 1
    out.push({
      timestamp: ts,
      duration: Math.max(0, Math.round(asNumber(duration))),
      direction: androidTypeToDirection(asText(type)),
      number: hidden ? '' : asText(number).trim(),
      name: cleanName(asText(name)),
      service: 'phone',
    })
  }
  return out
}

export function parseSqliteDatabase(SQL: SqlJsStatic, main: Uint8Array, wal?: Uint8Array): ImportResult {
  if (!isSqlite(main)) throw new Error('Das ist keine gültige SQLite-Datenbank.')
  const warnings: string[] = []
  let bytes = main
  if (wal && wal.length > 0) {
    const applied = applyWal(main, wal)
    bytes = applied.bytes
    if (applied.frames === 0) warnings.push('Die -wal-Datei enthielt keine zusätzlichen Einträge.')
  }
  const db = new SQL.Database(disableWalFlag(bytes))
  try {
    const t = tables(db)
    if (t.has('ZCALLRECORD')) {
      const records = readApple(db)
      if (!wal && records.length > 0) {
        warnings.push(
          'Tipp: Liegt neben der Datei eine „CallHistory.storedata-wal“, wähle sie zusätzlich aus – dort stehen oft die neuesten Anrufe.',
        )
      }
      return { records, source: 'ios-sqlite', sourceLabel: 'Anrufliste (iPhone/Mac)', warnings }
    }
    if (t.has('CALLS')) {
      return { records: readAndroid(db), source: 'ios-sqlite', sourceLabel: 'Anruf-Datenbank (Android)', warnings }
    }
    throw new Error('In der Datenbank wurde keine Anrufliste gefunden (erwartet: ZCALLRECORD oder calls).')
  } finally {
    db.close()
  }
}
