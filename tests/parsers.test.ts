import { describe, expect, it } from 'vitest'
import { parseAndroidXml } from '../src/lib/parsers/androidXml'
import { detectColumns, parseCsv, parseDateTime, parseDirection, parseDuration, parseJson } from '../src/lib/parsers/csv'
import { importFiles, parseTextFile } from '../src/lib/parsers/index'
import { decodeText } from '../src/lib/parsers/text'
import { parseVcard } from '../src/lib/parsers/vcard'
import { numberKey } from '../src/lib/phone'
import { loadSql } from './helpers'

const enc = (s: string) => new TextEncoder().encode(s)

const ANDROID_XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<!--File Created By SMS Backup & Restore v10.20.002 on 24/11/2026 18:00:00-->
<?xml-stylesheet type="text/xsl" href="calls.xsl"?>
<calls count="5" backup_set="abc" backup_date="1764000000000" type="full">
  <call number="+4915112345678" duration="125" date="1767225600000" type="1" presentation="1" subscription_id="1" post_dial_digits="" subscription_component_name="com.android.phone/com.android.services.telephony.TelephonyConnectionService" readable_date="01.01.2026 01:00:00" contact_name="Lisa M&#252;ller" />
  <call number="015112345678" duration="0" date="1767312000000" type="3" presentation="1" readable_date="02.01.2026 01:00:00" contact_name="(Unknown)" />
  <call number="+49301234567" duration="61" date="1767398400000" type="2" presentation="1" contact_name="Tom &amp; Jerry &gt; Pizza" />
  <call number="" duration="12" date="1767484800000" type="1" presentation="2" contact_name="(Unknown)" />
  <call number="+4917000000" duration="0" date="1767571200000" type="6" presentation="1" contact_name="null" />
</calls>`

describe('Android XML (SMS Backup & Restore)', () => {
  it('liest alle Anrufe mit Typ, Dauer und Namen', () => {
    const res = parseAndroidXml(ANDROID_XML)
    expect(res.records).toHaveLength(5)
    const [a, b, c, d, e] = res.records
    expect(a).toMatchObject({ duration: 125, direction: 'incoming', name: 'Lisa Müller', number: '+4915112345678' })
    expect(a.timestamp).toBe(1767225600000)
    expect(b).toMatchObject({ direction: 'missed', name: undefined })
    expect(c).toMatchObject({ direction: 'outgoing', name: 'Tom & Jerry > Pizza' })
    expect(d).toMatchObject({ number: '' }) // unterdrückt
    expect(e).toMatchObject({ direction: 'blocked', name: undefined })
  })

  it('erkennt ein SMS-Backup und gibt einen hilfreichen Fehler', () => {
    expect(() => parseTextFile('sms.xml', '<?xml version="1.0"?><smses count="1"><sms /></smses>')).toThrow(/SMS-Backup/)
  })
})

describe('CSV', () => {
  it('erkennt deutsche Spalten mit Semikolon', () => {
    const csv = `Name;Nummer;Datum;Uhrzeit;Dauer;Typ
Lisa;+49 151 1234567;24.11.2026;13:45;00:12:30;Eingehend
"Müller, Max";0151 7654321;24.11.2026;18:02:11;45;Ausgehend
;0800 123456;25.11.2026;09:00;0;Verpasst`
    const res = parseCsv(csv)
    expect(res.records).toHaveLength(3)
    expect(res.records[0]).toMatchObject({ name: 'Lisa', duration: 750, direction: 'incoming' })
    expect(new Date(res.records[0].timestamp).getHours()).toBe(13)
    expect(res.records[1]).toMatchObject({ name: 'Müller, Max', duration: 45, direction: 'outgoing' })
    expect(res.records[2]).toMatchObject({ direction: 'missed', duration: 0 })
  })

  it('erkennt englische Spalten mit Komma und Datum/Uhrzeit in einer Spalte', () => {
    const csv = `Contact Name,Phone Number,Date/Time,Duration (s),Call Type
Anna,+4915112345678,2026-03-01 20:15:00,3600,Incoming
Ben,+4915187654321,11/24/2026 1:45 PM,61,Outgoing
Ben,+4915187654321,2026-03-02T08:00:00Z,0,Missed`
    const res = parseCsv(csv)
    expect(res.records.map((r) => r.direction)).toEqual(['incoming', 'outgoing', 'missed'])
    const d = new Date(res.records[1].timestamp)
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 10, 24, 13, 45])
    expect(res.records[2].timestamp).toBe(Date.UTC(2026, 2, 2, 8, 0, 0))
  })

  it('meldet fehlende Pflichtspalten verständlich', () => {
    expect(() => parseCsv('foo,bar\n1,2')).toThrow(/Datums-Spalte/)
  })

  it('parst Dauern in vielen Schreibweisen', () => {
    expect(parseDuration('125')).toBe(125)
    expect(parseDuration('02:05')).toBe(125)
    expect(parseDuration('1:02:05')).toBe(3725)
    expect(parseDuration('1h 2m 5s')).toBe(3725)
    expect(parseDuration('2 Min. 5 Sek.')).toBe(125)
    expect(parseDuration('1 Std. 30 Min.')).toBe(5400)
    expect(parseDuration('2,5', 'min')).toBe(150)
    expect(parseDuration('')).toBeNull()
  })

  it('parst Datumsformate', () => {
    const local = (y: number, m: number, d: number, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime()
    expect(parseDateTime('24.11.2026 13:45')).toBe(local(2026, 11, 24, 13, 45))
    expect(parseDateTime('24.11.26, 13:45 Uhr')).toBe(local(2026, 11, 24, 13, 45))
    expect(parseDateTime('2026-11-24 13:45')).toBe(local(2026, 11, 24, 13, 45))
    expect(parseDateTime('24. November 2026 um 13:45')).toBe(local(2026, 11, 24, 13, 45))
    expect(parseDateTime('Nov 24, 2026 at 1:45 PM')).toBe(local(2026, 11, 24, 13, 45))
    expect(parseDateTime('1767225600000')).toBe(1767225600000)
    expect(parseDateTime('1767225600')).toBe(1767225600000)
    expect(parseDateTime('kein datum')).toBeNull()
  })

  it('ordnet Typen zu', () => {
    expect(parseDirection('Eingehender Anruf')).toBe('incoming')
    expect(parseDirection('Outgoing call')).toBe('outgoing')
    expect(parseDirection('Verpasst')).toBe('missed')
    expect(parseDirection('Abgelehnt')).toBe('rejected')
    expect(parseDirection('2')).toBe('outgoing')
    expect(parseDirection('???')).toBe('unknown')
  })

  it('verwechselt Kontaktname und Nummer nicht', () => {
    const cols = detectColumns(['Kontaktname', 'Telefonnummer', 'Datum', 'Gesprächsdauer', 'Anrufart'])
    expect(cols).toEqual({ name: 0, number: 1, datetime: 2, duration: 3, type: 4 })
  })

  it('liest JSON-Listen', () => {
    const res = parseJson(JSON.stringify([{ name: 'Anna', number: '+4915112345678', date: 1767225600000, duration: 30, type: 2 }]))
    expect(res.records[0]).toMatchObject({ name: 'Anna', duration: 30, direction: 'outgoing', timestamp: 1767225600000 })
  })
})

describe('Text-Dekodierung', () => {
  it('erkennt Windows-1252 (Excel) und UTF-16', () => {
    const latin1 = new Uint8Array([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72]) // "Müller"
    expect(decodeText(latin1)).toBe('Müller')
    const utf16 = new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0xe4, 0x00])
    expect(decodeText(utf16)).toBe('Aä')
  })
})

describe('vCard', () => {
  it('liest Namen und Nummern inkl. Quoted-Printable', () => {
    const vcf = `BEGIN:VCARD
VERSION:3.0
N:Müller;Lisa;;;
FN:Lisa Müller
TEL;type=CELL;type=VOICE;type=pref:+49 151 1234 5678
item1.TEL:030 1234567
END:VCARD
BEGIN:VCARD
VERSION:2.1
N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:B=C3=A4cker;J=C3=B6rg;;;
TEL;CELL:0170-9876543
END:VCARD`
    const map = parseVcard(vcf)
    expect(map.get(numberKey('015112345678'))).toBe('Lisa Müller')
    expect(map.get(numberKey('+49301234567'))).toBe('Lisa Müller')
    expect(map.get(numberKey('+491709876543'))).toBe('Jörg Bäcker')
  })
})

describe('Mehrere Dateien', () => {
  it('entfernt Duplikate aus überlappenden Backups und ergänzt Namen aus vCards', async () => {
    const xml2 = ANDROID_XML.replace('duration="61"', 'duration="62"')
    const vcf = 'BEGIN:VCARD\nFN:Pizza Mario\nTEL:+49 30 1234567\nEND:VCARD'
    const csv = 'Nummer;Datum;Dauer;Typ\n+49301234567;01.06.2026 12:00;90;ausgehend'
    const res = await importFiles(
      [
        { name: 'calls-1.xml', bytes: enc(ANDROID_XML) },
        { name: 'calls-2.xml', bytes: enc(xml2) },
        { name: 'kontakte.vcf', bytes: enc(vcf) },
        { name: 'liste.csv', bytes: enc(csv) },
      ],
      loadSql,
    )
    // 5 + 1 (geänderte Dauer = anderer Anruf) + 1 aus CSV
    expect(res.records).toHaveLength(7)
    expect(res.duplicatesRemoved).toBe(4)
    const csvRecord = res.records.find((r) => r.duration === 90)!
    expect(csvRecord.name).toBe('Pizza Mario')
    expect(res.records.map((r) => r.timestamp)).toEqual([...res.records.map((r) => r.timestamp)].sort((a, b) => a - b))
  })

  it('wirft einen verständlichen Fehler, wenn nichts lesbar ist', async () => {
    await expect(importFiles([{ name: 'x.csv', bytes: enc('a,b\n1,2') }], loadSql)).rejects.toThrow(/Datums-Spalte/)
  })
})
