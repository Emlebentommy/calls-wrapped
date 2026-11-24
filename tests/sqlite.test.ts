import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it } from 'vitest'
import { applyWal, isSqlite, isWal, parseSqliteDatabase } from '../src/lib/parsers/sqlite'
import { importFiles } from '../src/lib/parsers/index'
import { loadSql } from './helpers'

const APPLE_EPOCH = 978307200
const dir = mkdtempSync(join(tmpdir(), 'cw-sqlite-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** Baut eine CallHistory.storedata wie auf iPhone/Mac nach – im WAL-Modus. */
function buildAppleDb(name: string) {
  const path = join(dir, name)
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;')
  db.exec(`CREATE TABLE ZCALLRECORD (Z_PK INTEGER PRIMARY KEY, Z_ENT INTEGER, ZANSWERED INTEGER, ZCALLTYPE INTEGER,
    ZORIGINATED INTEGER, ZDATE TIMESTAMP, ZDURATION FLOAT, ZADDRESS BLOB, ZNAME VARCHAR, ZSERVICE_PROVIDER VARCHAR)`)
  const insert = db.prepare('INSERT INTO ZCALLRECORD (ZANSWERED, ZCALLTYPE, ZORIGINATED, ZDATE, ZDURATION, ZADDRESS, ZNAME, ZSERVICE_PROVIDER) VALUES (?,?,?,?,?,?,?,?)')
  const appleTs = (iso: string) => new Date(iso).getTime() / 1000 - APPLE_EPOCH
  return { db, path, insert, appleTs }
}

describe('iPhone CallHistory.storedata', () => {
  it('liest ZCALLRECORD inklusive Einträgen, die nur in der -wal-Datei stehen', async () => {
    const { db, path, insert, appleTs } = buildAppleDb('CallHistory.storedata')
    // Erste Einträge per Checkpoint in die Hauptdatei schreiben …
    insert.run(1, 1, 1, appleTs('2026-01-01T00:04:00Z'), 461.4, new TextEncoder().encode('+4915112345678'), null, 'com.apple.Telephony')
    insert.run(1, 1, 0, appleTs('2026-02-14T21:41:00Z'), 11565, '+49 151 1234 5678', 'Lisa', 'com.apple.Telephony')
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);')
    // … weitere Einträge bleiben nur im WAL
    insert.run(0, 1, 0, appleTs('2026-03-01T10:00:00Z'), 0, '+49301234567', null, 'com.apple.Telephony')
    insert.run(1, 8, 1, appleTs('2026-03-02T19:30:00Z'), 600, 'freund@example.com', null, 'com.apple.FaceTime')
    insert.run(1, 1, 0, appleTs('2026-03-03T19:30:00Z'), 300, '+4917012345678', null, 'net.whatsapp.WhatsApp')

    const main = new Uint8Array(readFileSync(path))
    const wal = new Uint8Array(readFileSync(path + '-wal'))
    expect(isSqlite(main)).toBe(true)
    expect(isWal(wal)).toBe(true)

    const SQL = await loadSql()
    const onlyMain = parseSqliteDatabase(SQL, main)
    expect(onlyMain.records).toHaveLength(2)
    expect(onlyMain.warnings.join(' ')).toMatch(/-wal/)

    const both = parseSqliteDatabase(SQL, main, wal)
    expect(both.records).toHaveLength(5)
    const [first, second, missed, facetime, whatsapp] = both.records
    expect(first).toMatchObject({ direction: 'outgoing', duration: 461, number: '+4915112345678' })
    expect(first.timestamp).toBe(Date.parse('2026-01-01T00:04:00Z'))
    expect(second).toMatchObject({ direction: 'incoming', duration: 11565, name: 'Lisa' })
    expect(missed).toMatchObject({ direction: 'missed', duration: 0 })
    expect(facetime).toMatchObject({ service: 'facetime', number: 'freund@example.com' })
    expect(whatsapp).toMatchObject({ service: 'whatsapp', direction: 'incoming' })
    db.close()
  })

  it('ignoriert beschädigte WAL-Frames', async () => {
    const { db, path, insert, appleTs } = buildAppleDb('Broken.storedata')
    insert.run(1, 1, 1, appleTs('2026-01-01T10:00:00Z'), 60, '+4915112345678', null, 'com.apple.Telephony')
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);')
    insert.run(1, 1, 1, appleTs('2026-01-02T10:00:00Z'), 60, '+4915112345678', null, 'com.apple.Telephony')
    const main = new Uint8Array(readFileSync(path))
    const wal = new Uint8Array(readFileSync(path + '-wal'))
    wal[wal.length - 10] ^= 0xff // Seiteninhalt verfälschen → Prüfsumme passt nicht mehr
    expect(applyWal(main, wal).frames).toBe(0)
    const SQL = await loadSql()
    expect(parseSqliteDatabase(SQL, main, wal).records).toHaveLength(1)
    db.close()
  })

  it('ordnet die -wal-Datei beim Mehrfach-Import automatisch zu', async () => {
    const { db, path, insert, appleTs } = buildAppleDb('Pair.storedata')
    insert.run(1, 1, 1, appleTs('2026-05-01T10:00:00Z'), 60, '+4915112345678', null, 'com.apple.Telephony')
    insert.run(1, 1, 0, appleTs('2026-05-02T10:00:00Z'), 90, '+4915112345678', null, 'com.apple.Telephony')
    expect(existsSync(path + '-wal')).toBe(true)
    const res = await importFiles(
      [
        { name: 'Pair.storedata-wal', bytes: new Uint8Array(readFileSync(path + '-wal')) },
        { name: 'Pair.storedata', bytes: new Uint8Array(readFileSync(path)) },
      ],
      loadSql,
    )
    expect(res.records).toHaveLength(2)
    db.close()
  })
})

describe('Android calllog.db', () => {
  it('liest die Tabelle calls', async () => {
    const path = join(dir, 'calllog.db')
    const db = new DatabaseSync(path)
    db.exec('CREATE TABLE calls (_id INTEGER PRIMARY KEY, number TEXT, date INTEGER, duration INTEGER, type INTEGER, name TEXT, presentation INTEGER)')
    db.prepare('INSERT INTO calls (number, date, duration, type, name, presentation) VALUES (?,?,?,?,?,?)').run('+4915112345678', 1767225600000, 42, 2, 'Mama', 1)
    db.close()
    const SQL = await loadSql()
    const res = parseSqliteDatabase(SQL, new Uint8Array(readFileSync(path)))
    expect(res.records).toEqual([
      { timestamp: 1767225600000, duration: 42, direction: 'outgoing', number: '+4915112345678', name: 'Mama', service: 'phone' },
    ])
  })
})
