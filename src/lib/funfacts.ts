import { fmt, fmt1 } from './format'

export interface FunFact {
  emoji: string
  text: string
}

interface Comparison {
  emoji: string
  minutes: number
  label: (n: string) => string
}

const COMPARISONS: Comparison[] = [
  { emoji: '☕', minutes: 15, label: (n) => `${n} Kaffeepausen` },
  { emoji: '📺', minutes: 45, label: (n) => `${n} Serienfolgen` },
  { emoji: '⚽', minutes: 90, label: (n) => `${n} Fußballspiele` },
  { emoji: '🍿', minutes: 120, label: (n) => `${n} Kinofilme` },
  { emoji: '🚄', minutes: 240, label: (n) => `${n} Zugfahrten Berlin–München` },
  { emoji: '✈️', minutes: 11 * 60, label: (n) => `${n} Flüge nach New York und zurück` },
]

/** Wählt anschauliche Vergleiche für die gesamte Gesprächszeit. */
export function minuteComparisons(totalSeconds: number, count = 2): FunFact[] {
  const minutes = totalSeconds / 60
  const scored = COMPARISONS.map((c) => ({ c, n: minutes / c.minutes }))
    .filter(({ n }) => n >= 2)
    // Am schönsten lesen sich Werte zwischen etwa 5 und 300
    .sort((a, b) => Math.abs(Math.log10(a.n) - 1.4) - Math.abs(Math.log10(b.n) - 1.4))
    .slice(0, count)
    .sort((a, b) => a.c.minutes - b.c.minutes)
  return scored.map(({ c, n }) => ({ emoji: c.emoji, text: c.label(n >= 10 ? fmt(n) : fmt1(n)) }))
}

/** "Das sind 3 Tage, 4 Stunden am Stück" */
export function continuousTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const days = Math.floor(hours / 24)
  const restH = hours % 24
  if (days >= 1) {
    return `${fmt(days)} ${days === 1 ? 'Tag' : 'Tage'}${restH ? ` und ${restH} ${restH === 1 ? 'Stunde' : 'Stunden'}` : ''} am Stück`
  }
  if (hours >= 1) return `${hours} ${hours === 1 ? 'Stunde' : 'Stunden'} am Stück`
  return `${Math.round(totalSeconds / 60)} Minuten am Stück`
}
