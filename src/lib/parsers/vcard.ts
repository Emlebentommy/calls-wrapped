import { numberKey } from '../phone'

/**
 * Liest Kontakte aus einer vCard-Datei (.vcf) – z. B. aus „Kontakte teilen“ am iPhone
 * oder dem Kontakte-Export unter Android. Ergebnis: Nummern-Schlüssel → Name.
 * So bekommen iPhone-Anruflisten (die oft nur Nummern enthalten) wieder Namen.
 */

export function looksLikeVcard(text: string): boolean {
  return /BEGIN:VCARD/i.test(text.slice(0, 2000))
}

function decodeQuotedPrintable(value: string, charset = 'utf-8'): string {
  const bytes: number[] = []
  const v = value.replace(/=\r?\n/g, '')
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '=' && /^[0-9A-F]{2}$/i.test(v.slice(i + 1, i + 3))) {
      bytes.push(parseInt(v.slice(i + 1, i + 3), 16))
      i += 2
    } else {
      bytes.push(v.charCodeAt(i) & 0xff)
    }
  }
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes))
  } catch {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes))
  }
}

function unescapeValue(v: string): string {
  return v.replace(/\\n/gi, ' ').replace(/\\([,;:\\])/g, '$1').trim()
}

export function parseVcard(text: string): Map<string, string> {
  // Zeilenfaltung auflösen (Fortsetzungszeilen beginnen mit Leerzeichen/Tab);
  // bei Quoted-Printable endet eine fortgesetzte Zeile mit "=".
  const unfolded = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '')
  const lines: string[] = []
  for (const line of unfolded.split('\n')) {
    if (lines.length && /ENCODING=QUOTED-PRINTABLE/i.test(lines[lines.length - 1]) && lines[lines.length - 1].endsWith('=')) {
      lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + line
    } else lines.push(line)
  }

  const result = new Map<string, string>()
  let fn: string | undefined
  let n: string | undefined
  let tels: string[] = []

  const flush = () => {
    const name = fn || n
    if (name) {
      for (const tel of tels) {
        const key = numberKey(tel)
        if (key !== 'private' && !result.has(key)) result.set(key, name)
      }
    }
    fn = undefined
    n = undefined
    tels = []
  }

  for (const line of lines) {
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const left = line.slice(0, idx)
    let value = line.slice(idx + 1)
    const [prop, ...params] = left.split(';')
    const name = prop.replace(/^item\d+\./i, '').toUpperCase()
    const paramStr = params.join(';').toUpperCase()
    if (paramStr.includes('QUOTED-PRINTABLE')) {
      const charset = /CHARSET=([\w-]+)/i.exec(params.join(';'))?.[1] ?? 'utf-8'
      value = decodeQuotedPrintable(value, charset)
    }
    if (name === 'BEGIN' && value.trim().toUpperCase() === 'VCARD') {
      flush()
    } else if (name === 'END' && value.trim().toUpperCase() === 'VCARD') {
      flush()
    } else if (name === 'FN') {
      fn = unescapeValue(value)
    } else if (name === 'N') {
      const [last = '', first = ''] = value.split(';').map(unescapeValue)
      n = [first, last].filter(Boolean).join(' ') || undefined
    } else if (name === 'TEL') {
      tels.push(value.replace(/^tel:/i, '').trim())
    }
  }
  flush()
  return result
}
