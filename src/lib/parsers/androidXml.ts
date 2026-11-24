import type { CallDirection, CallRecord, ImportResult } from '../types'
import { cleanName } from '../phone'
import { decodeEntities } from './text'

/**
 * Parser für Anruf-Backups der Android-App „SMS Backup & Restore“ (calls-*.xml).
 *
 * Aufbau:
 *   <calls count="2">
 *     <call number="+4915112345678" duration="125" date="1700000000000" type="1"
 *           presentation="1" contact_name="Max Mustermann" … />
 *   </calls>
 *
 * Wir lesen die Datei bewusst ohne DOMParser (Regex über die <call>-Tags), damit
 * auch sehr große Backups schnell gehen und der Code in Tests ohne DOM läuft.
 */

const ANDROID_TYPES: Record<string, CallDirection> = {
  '1': 'incoming',
  '2': 'outgoing',
  '3': 'missed',
  '4': 'voicemail',
  '5': 'rejected',
  '6': 'blocked',
  '7': 'incoming', // auf einem anderen Gerät angenommen
}

export function androidTypeToDirection(type: string | number | undefined): CallDirection {
  return ANDROID_TYPES[String(type ?? '').trim()] ?? 'unknown'
}

const CALL_TAG = /<call\b((?:[^>"']|"[^"]*"|'[^']*')*)\/?>/g
const ATTR = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

function parseAttributes(src: string): Record<string, string> {
  const out: Record<string, string> = {}
  ATTR.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = ATTR.exec(src))) {
    out[m[1]] = decodeEntities(m[2] ?? m[3] ?? '')
  }
  return out
}

export function looksLikeAndroidCallsXml(text: string): boolean {
  const head = text.slice(0, 4000)
  return /<calls[\s>]/.test(head) || /<call\s[^>]*\bduration=/.test(head)
}

export function looksLikeAndroidSmsXml(text: string): boolean {
  return /<smses[\s>]/.test(text.slice(0, 4000))
}

export function parseAndroidXml(text: string): ImportResult {
  const records: CallRecord[] = []
  const warnings: string[] = []
  let skipped = 0

  CALL_TAG.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = CALL_TAG.exec(text))) {
    const a = parseAttributes(m[1])
    const timestamp = Number(a.date)
    if (!Number.isFinite(timestamp) || timestamp <= 0) {
      skipped++
      continue
    }
    const presentation = a.presentation ?? '1'
    const hidden = presentation !== '1' && presentation !== ''
    records.push({
      timestamp,
      duration: Math.max(0, Math.round(Number(a.duration) || 0)),
      direction: androidTypeToDirection(a.type),
      number: hidden ? '' : (a.number ?? '').trim(),
      name: cleanName(a.contact_name ?? a.name),
      service: 'phone',
    })
  }

  if (skipped > 0) warnings.push(`${skipped} Einträge ohne gültiges Datum wurden übersprungen.`)
  if (records.length === 0) warnings.push('In der Datei wurden keine Anrufe gefunden.')

  return {
    records,
    source: 'android-xml',
    sourceLabel: 'SMS Backup & Restore (Android)',
    warnings,
  }
}
