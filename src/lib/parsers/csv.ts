import type { CallDirection, CallRecord, ImportResult } from '../types'
import { cleanName } from '../phone'

/**
 * Generischer CSV-Import mit automatischer Spaltenerkennung (deutsch & englisch).
 * Deckt Exporte von iMazing, „Call Log Backup“-Apps, Excel-Listen usw. ab.
 */

// ---------------------------------------------------------------------------
// CSV lesen (RFC 4180 inkl. Anführungszeichen und Zeilenumbrüchen in Feldern)
// ---------------------------------------------------------------------------

export function detectDelimiter(text: string): string {
  const firstLines = text.split(/\r?\n/).slice(0, 5).join('\n')
  const candidates = [';', ',', '\t', '|']
  let best = ','
  let bestScore = -1
  for (const d of candidates) {
    // Trennzeichen in Anführungszeichen ignorieren
    const stripped = firstLines.replace(/"[^"]*"/g, '')
    const score = stripped.split(d).length - 1
    if (score > bestScore) {
      best = d
      bestScore = score
    }
  }
  return best
}

export function parseCsvRows(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += c
      continue
    }
    if (c === '"' && field === '') inQuotes = true
    else if (c === delimiter) {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some((f) => f.trim() !== '')) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((f) => f.trim() !== '')) rows.push(row)
  return rows.map((r) => r.map((f) => f.trim()))
}

// ---------------------------------------------------------------------------
// Spaltenerkennung
// ---------------------------------------------------------------------------

type Field = 'name' | 'number' | 'datetime' | 'date' | 'time' | 'duration' | 'type' | 'service'

const HEADER_PATTERNS: [Field, RegExp][] = [
  ['type', /^(type|typ|call ?type|anruf(art|typ)|art|direction|richtung|status|kategorie|category|verbindungsart)$/],
  ['duration', /(duration|dauer|length|länge|laenge|sekunden|seconds|minuten|minutes|gesprächszeit|gespraechszeit)/],
  ['datetime', /^(date ?\/ ?time|datum ?\/ ?(uhr)?zeit|datum und uhrzeit|date and time|timestamp|zeitstempel|start(zeit|time)?|beginn|call date|anrufzeit|verbindungsbeginn|datetime|created)$/],
  ['date', /^(date|datum|day|tag)$/],
  ['time', /^(time|uhrzeit|zeit|startzeit|start time)$/],
  ['number', /(number|nummer|phone|telefon|rufnummer|address|adresse|from ?\/ ?to|gegenstelle|anschluss|^tel$|^handle$)/],
  ['name', /(name|kontakt|contact|anrufer|caller|partner|person)/],
  ['service', /^(service|dienst|app|provider|anbieter)$/],
]

export function detectColumns(header: string[]): Partial<Record<Field, number>> {
  const map: Partial<Record<Field, number>> = {}
  header.forEach((raw, idx) => {
    const h = raw
      .toLowerCase()
      .replace(/[_]+/g, ' ')
      .replace(/\(.*?\)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    for (const [field, re] of HEADER_PATTERNS) {
      if (map[field] !== undefined) continue
      if (re.test(h)) {
        // "Kontaktname" soll nicht als Nummer gelten usw. – erste passende Regel gewinnt
        map[field] = idx
        return
      }
    }
  })
  // Eine Spalte "Datum" ohne "Uhrzeit" ist ein Datum mit Zeit
  if (map.date !== undefined && map.time === undefined && map.datetime === undefined) {
    map.datetime = map.date
    delete map.date
  }
  if (map.time !== undefined && map.date === undefined && map.datetime === undefined) {
    map.datetime = map.time
    delete map.time
  }
  return map
}

// ---------------------------------------------------------------------------
// Werte parsen
// ---------------------------------------------------------------------------

/** Dauer in Sekunden aus "125", "02:05", "1:02:05", "1h 2m 5s", "2 Min. 5 Sek." … */
export function parseDuration(value: string, unitHint: 's' | 'min' | 'ms' = 's'): number | null {
  const v = value.trim().toLowerCase()
  if (!v) return null
  const clock = v.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?(?:[.,]\d+)?$/)
  if (clock) {
    const [a, b, c] = [Number(clock[1]), Number(clock[2]), clock[3] !== undefined ? Number(clock[3]) : null]
    return c === null ? a * 60 + b : a * 3600 + b * 60 + c
  }
  const num = v.replace(',', '.').match(/^-?\d+(?:\.\d+)?$/)
  if (num) {
    const n = Number(num[0])
    if (unitHint === 'min') return Math.round(n * 60)
    if (unitHint === 'ms') return Math.round(n / 1000)
    return Math.round(n)
  }
  let total = 0
  let matched = false
  const re = /(\d+(?:[.,]\d+)?)\s*(h|std|stunden?|hours?|hrs?|m|min|minuten?|minutes?|mins?|s|sek|sekunden?|sec|seconds?|secs?)\.?/g
  let m: RegExpExecArray | null
  while ((m = re.exec(v))) {
    matched = true
    const n = Number(m[1].replace(',', '.'))
    const unit = m[2]
    if (/^(h|std|stunde|stunden|hour|hours|hr|hrs)$/.test(unit)) total += n * 3600
    else if (/^(m|min|minute|minuten|minutes|mins)$/.test(unit)) total += n * 60
    else total += n
  }
  return matched ? Math.round(total) : null
}

const MONTHS: Record<string, number> = {
  jan: 1, januar: 1, january: 1, jän: 1, jänner: 1,
  feb: 2, februar: 2, february: 2,
  mär: 3, mrz: 3, märz: 3, maerz: 3, mar: 3, march: 3,
  apr: 4, april: 4,
  mai: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oct: 10, oktober: 10, october: 10,
  nov: 11, november: 11,
  dez: 12, dec: 12, dezember: 12, december: 12,
}

function makeDate(y: number, mo: number, d: number, h = 0, mi = 0, s = 0): number | null {
  if (y < 100) y += 2000
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null
  const date = new Date(y, mo - 1, d, h, mi, s)
  return Number.isNaN(date.getTime()) ? null : date.getTime()
}

function parseTimePart(t: string | undefined): [number, number, number] | null {
  if (!t) return [0, 0, 0]
  const m = t.trim().toLowerCase().match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:[.,]\d+)?\s*(am|pm|a\.m\.|p\.m\.)?\s*(uhr)?$/)
  if (!m) return null
  let h = Number(m[1])
  const ampm = m[4]?.replace(/\./g, '')
  if (ampm === 'pm' && h < 12) h += 12
  if (ampm === 'am' && h === 12) h = 0
  return [h, Number(m[2]), m[3] ? Number(m[3]) : 0]
}

/** Zeitpunkt (ms) aus vielen gängigen Formaten. */
export function parseDateTime(value: string, preferDayFirst = true): number | null {
  const v = value.trim()
  if (!v) return null

  // Unix-Zeitstempel
  if (/^\d{12,14}$/.test(v)) return Number(v)
  if (/^\d{9,11}$/.test(v)) return Number(v) * 1000

  // ISO 8601: 2026-11-24, 2026-11-24 13:45, 2026-11-24T13:45:00Z
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i)
  if (iso) {
    if (iso[7]) {
      const t = Date.parse(v.replace(' ', 'T'))
      return Number.isNaN(t) ? null : t
    }
    return makeDate(+iso[1], +iso[2], +iso[3], +(iso[4] ?? 0), +(iso[5] ?? 0), +(iso[6] ?? 0))
  }

  // Deutsch: 24.11.2026 13:45[:12] bzw. 24.11.26, 13:45 Uhr
  const de = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?:[,\s]+(?:um\s+)?(.+))?$/i)
  if (de) {
    const t = parseTimePart(de[4])
    if (!t) return null
    return makeDate(+de[3], +de[2], +de[1], ...t)
  }

  // Schrägstrich: 11/24/2026 1:45 PM oder 24/11/2026 13:45
  const sl = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[,\s]+(.+))?$/)
  if (sl) {
    const t = parseTimePart(sl[4])
    if (!t) return null
    let [a, b] = [+sl[1], +sl[2]]
    const dayFirst = a > 12 ? true : b > 12 ? false : preferDayFirst
    if (!dayFirst) [a, b] = [b, a]
    return makeDate(+sl[3], b, a, ...t)
  }

  // Textmonate: "24. November 2026 um 13:45", "Nov 24, 2026 at 1:45 PM"
  const lower = v.toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ')
  const dm = lower.match(/^(?:\p{L}+\.?\s)?(\d{1,2})\.?\s([\p{L}]+)\.?\s(\d{4})(?:\s(?:um|at)?\s?(.+))?$/u)
  if (dm && MONTHS[dm[2]]) {
    const t = parseTimePart(dm[4])
    if (t) return makeDate(+dm[3], MONTHS[dm[2]], +dm[1], ...t)
  }
  const md = lower.match(/^(?:\p{L}+\.?\s)?([\p{L}]+)\.?\s(\d{1,2})(?:st|nd|rd|th)?\s(\d{4})(?:\s(?:um|at)?\s?(.+))?$/u)
  if (md && MONTHS[md[1]]) {
    const t = parseTimePart(md[4])
    if (t) return makeDate(+md[3], MONTHS[md[1]], +md[2], ...t)
  }

  const fallback = Date.parse(v)
  return Number.isNaN(fallback) ? null : fallback
}

/** Ordnet freie Typ-Bezeichnungen einer Richtung zu. */
export function parseDirection(value: string): CallDirection {
  const v = value.trim().toLowerCase()
  if (!v) return 'unknown'
  const numeric: Record<string, CallDirection> = {
    '1': 'incoming',
    '2': 'outgoing',
    '3': 'missed',
    '4': 'voicemail',
    '5': 'rejected',
    '6': 'blocked',
    '7': 'incoming',
  }
  if (numeric[v]) return numeric[v]
  if (/(verpasst|missed|entgangen|nicht angenommen|unbeantwortet eingehend)/.test(v)) return 'missed'
  if (/(abgelehnt|rejected|declined|refused)/.test(v)) return 'rejected'
  if (/(blockiert|blocked|gesperrt)/.test(v)) return 'blocked'
  if (/(voicemail|mailbox|anrufbeantworter)/.test(v)) return 'voicemail'
  if (/(ausgehend|abgehend|outgoing|outbound|dialed|dialled|gewählt|gewaehlt|^out$|^ausg)/.test(v)) return 'outgoing'
  if (/(eingehend|incoming|inbound|received|angenommen|^in$|^eing)/.test(v)) return 'incoming'
  return 'unknown'
}

// ---------------------------------------------------------------------------
// Tabellen → Anrufe (gemeinsam für CSV und JSON)
// ---------------------------------------------------------------------------

export function rowsToRecords(header: string[], rows: string[][]): { records: CallRecord[]; warnings: string[] } {
  const cols = detectColumns(header)
  const warnings: string[] = []
  if (cols.datetime === undefined && cols.date === undefined) {
    throw new Error('Keine Datums-Spalte gefunden. Erwartet wird z. B. „Datum“, „Date“ oder „Zeitstempel“.')
  }
  if (cols.number === undefined && cols.name === undefined) {
    throw new Error('Keine Spalte für Nummer oder Name gefunden. Erwartet wird z. B. „Nummer“, „Number“ oder „Name“.')
  }
  if (cols.type === undefined) {
    warnings.push('Keine Spalte für den Anruf-Typ gefunden – eingehend/ausgehend kann nicht unterschieden werden.')
  }
  if (cols.duration === undefined) {
    warnings.push('Keine Spalte für die Gesprächsdauer gefunden – alle Dauern werden als 0 gewertet.')
  }

  const durationHeader = cols.duration !== undefined ? header[cols.duration].toLowerCase() : ''
  const unitHint: 's' | 'min' | 'ms' = /\bms\b|millisek/.test(durationHeader)
    ? 'ms'
    : /min/.test(durationHeader) && !/sek|sec/.test(durationHeader)
      ? 'min'
      : 's'

  // Tag/Monat-Reihenfolge für Schrägstrich-Daten anhand der ganzen Spalte bestimmen
  const dateCol = cols.datetime ?? cols.date!
  let dayFirst = true
  for (const r of rows) {
    const m = r[dateCol]?.match(/^(\d{1,2})\/(\d{1,2})\//)
    if (m) {
      if (+m[1] > 12) {
        dayFirst = true
        break
      }
      if (+m[2] > 12) {
        dayFirst = false
        break
      }
    }
  }

  const records: CallRecord[] = []
  let badDates = 0
  for (const r of rows) {
    const get = (f: Field) => (cols[f] !== undefined ? (r[cols[f]!] ?? '') : '')
    let ts: number | null
    if (cols.date !== undefined && cols.time !== undefined) {
      ts = parseDateTime(`${get('date')} ${get('time')}`.trim(), dayFirst)
    } else {
      ts = parseDateTime(get('datetime'), dayFirst)
    }
    if (ts === null) {
      badDates++
      continue
    }
    const duration = cols.duration !== undefined ? (parseDuration(get('duration'), unitHint) ?? 0) : 0
    const rawType = get('type')
    let direction = parseDirection(rawType)
    // Manche Exporte kennzeichnen verpasste Anrufe nur über die Dauer 0
    if (direction === 'unknown' && cols.type !== undefined && duration === 0 && /(eingehend|incoming)/i.test(rawType)) {
      direction = 'missed'
    }
    records.push({
      timestamp: ts,
      duration: Math.max(0, duration),
      direction,
      number: get('number'),
      name: cleanName(get('name')),
      service: get('service').toLowerCase().includes('facetime') ? 'facetime' : 'phone',
    })
  }
  if (badDates > 0) warnings.push(`${badDates} Zeilen hatten kein lesbares Datum und wurden übersprungen.`)
  return { records, warnings }
}

export function parseCsv(text: string): ImportResult {
  const rows = parseCsvRows(text)
  if (rows.length < 2) throw new Error('Die CSV-Datei enthält keine Daten.')
  // Kopfzeile suchen: manche Exporte haben vorab Titelzeilen
  let headerIdx = 0
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const cols = detectColumns(rows[i])
    if ((cols.datetime !== undefined || cols.date !== undefined) && (cols.number !== undefined || cols.name !== undefined)) {
      headerIdx = i
      break
    }
  }
  const { records, warnings } = rowsToRecords(rows[headerIdx], rows.slice(headerIdx + 1))
  return { records, source: 'csv', sourceLabel: 'CSV-Datei', warnings }
}

export function parseJson(text: string): ImportResult {
  const data: unknown = JSON.parse(text)
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? (Object.values(data).find((v) => Array.isArray(v)) as unknown[] | undefined)
      : undefined
  if (!list || list.length === 0) throw new Error('Die JSON-Datei enthält keine Liste von Anrufen.')
  const keys = Array.from(new Set(list.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : []))))
  const rows = list.map((o) => keys.map((k) => {
    const v = (o as Record<string, unknown>)[k]
    return v == null ? '' : String(v)
  }))
  const { records, warnings } = rowsToRecords(keys, rows)
  return { records, source: 'json', sourceLabel: 'JSON-Datei', warnings }
}
