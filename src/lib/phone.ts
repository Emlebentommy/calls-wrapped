/**
 * Hilfsfunktionen rund um Telefonnummern: Vergleichsschlüssel, Formatierung,
 * Maskierung für geteilte Grafiken und Initialen für Avatare.
 */

const PRIVATE_MARKERS = new Set([
  '',
  '-1',
  '-2',
  '-3',
  '-4',
  'private',
  'privat',
  'unknown',
  'unbekannt',
  'anonymous',
  'anonym',
  'restricted',
  'blocked',
  'null',
  'withheld',
  'payphone',
])

/** true, wenn die Nummer unterdrückt/unbekannt ist. */
export function isPrivateNumber(raw: string | undefined | null): boolean {
  if (!raw) return true
  const s = raw.trim().toLowerCase()
  if (PRIVATE_MARKERS.has(s)) return true
  // Nur Sonderzeichen, keine Ziffern und keine E-Mail
  return !/\d/.test(s) && !s.includes('@')
}

/**
 * Vergleichsschlüssel für eine Nummer. Die gleiche Nummer taucht in Anruflisten
 * in verschiedenen Schreibweisen auf ("+49 151 123…", "0151123…", "0049151…").
 * Wir vergleichen deshalb die letzten 9 Ziffern – so macht es im Prinzip auch
 * Android intern (PhoneNumberUtils.compare).
 */
export function numberKey(raw: string): string {
  if (isPrivateNumber(raw)) return 'private'
  const s = raw.trim().toLowerCase()
  if (s.includes('@')) return 'm:' + s
  const digits = s.replace(/\D/g, '')
  if (digits.length >= 8) return 'n:' + digits.slice(-9)
  return 'n:' + digits
}

/** Normalisiert eine Nummer grob in internationales Format (für Anzeige/Abgleich). */
export function toInternational(raw: string, defaultCountry = '49'): string {
  const s = raw.trim()
  if (s.includes('@')) return s.toLowerCase()
  const digits = s.replace(/\D/g, '')
  if (!digits) return s
  if (s.startsWith('+')) return '+' + digits
  if (digits.startsWith('00')) return '+' + digits.slice(2)
  if (digits.startsWith('0') && digits.length > 6) return '+' + defaultCountry + digits.slice(1)
  return digits
}

/** Gängige Ländervorwahlen, damit wir hübsch gruppieren können. */
const COUNTRY_CODES = ['1', '7', '20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45', '46', '47', '48', '49', '351', '352', '353', '358', '359', '370', '371', '372', '380', '385', '386', '420', '421', '90', '86', '81', '82', '91', '61', '64', '55', '52', '54', '971', '972']

function splitCountry(intl: string): [string, string] | null {
  if (!intl.startsWith('+')) return null
  const digits = intl.slice(1)
  for (const len of [3, 2, 1]) {
    const cc = digits.slice(0, len)
    if (COUNTRY_CODES.includes(cc)) return [cc, digits.slice(len)]
  }
  return [digits.slice(0, 2), digits.slice(2)]
}

/** Formatiert eine Nummer lesbar, z. B. "+49 151 2345 6789". */
export function formatNumber(raw: string): string {
  if (isPrivateNumber(raw)) return 'Unbekannte Nummer'
  if (raw.includes('@')) return raw.trim()
  const trimmed = raw.trim()
  // Schon formatiert? Dann so lassen.
  if (/\s/.test(trimmed)) return trimmed
  const intl = toInternational(trimmed)
  const parts = splitCountry(intl)
  if (!parts) return trimmed
  const [cc, rest] = parts
  if (rest.length < 6) return `+${cc} ${rest}`
  const area = rest.slice(0, 3)
  const tail = rest.slice(3)
  const groups = tail.match(/.{1,4}/g) ?? []
  return `+${cc} ${area} ${groups.join(' ')}`
}

/** Maskiert eine Nummer für das Teilen, z. B. "+49 151 •••• ••89". */
export function maskNumber(raw: string): string {
  if (isPrivateNumber(raw)) return 'Unbekannte Nummer'
  if (raw.includes('@')) {
    const [user, domain] = raw.split('@')
    return `${user.slice(0, 1)}•••@${domain}`
  }
  const intl = toInternational(raw.trim())
  const digits = intl.replace(/\D/g, '')
  const parts = splitCountry(intl)
  const last = digits.slice(-2)
  if (parts) {
    const [cc, rest] = parts
    return `+${cc} ${rest.slice(0, 3)} •••• ••${last}`
  }
  return `${digits.slice(0, 3)} •••• ••${last}`
}

/** Initialen für Avatare: "Lisa Müller" → "LM", "Mama" → "MA". */
export function initials(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim()
  if (!clean) return '?'
  if (/^[+\d\s-]+$/.test(clean)) return '#'
  const words = clean.split(/[\s-]+/).filter(Boolean)
  if (words.length === 1) {
    const w = words[0]
    return (w[0] + (w[1] ?? '')).toUpperCase()
  }
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

/** Anonymisierter Anzeigename für das Teilen: "Lisa Müller" → "L. M." */
export function anonymizeName(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim()
  if (!clean) return '?'
  const words = clean.split(/\s+/).filter(Boolean)
  return words
    .slice(0, 3)
    .map((w) => w[0].toUpperCase() + '.')
    .join(' ')
}

const PLACEHOLDER_NAMES = new Set([
  '',
  '(unknown)',
  'unknown',
  'unbekannt',
  '(unbekannt)',
  'null',
  'undefined',
  'no name',
  'kein name',
])

/** Bereinigt Kontaktnamen aus Exporten ("(Unknown)", "null" …). */
export function cleanName(name: string | undefined | null): string | undefined {
  if (name == null) return undefined
  const s = String(name).trim()
  if (PLACEHOLDER_NAMES.has(s.toLowerCase())) return undefined
  // Manche Exporte schreiben die Nummer in das Namensfeld
  if (/^[+\d\s()/-]+$/.test(s)) return undefined
  return s
}
