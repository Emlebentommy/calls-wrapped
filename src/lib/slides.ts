import type { Contact, WrappedStats } from './stats'
import { THEMES, type Decor, type Theme } from './themes'
import { anonymizeName, maskNumber } from './phone'

/** Welche Slides es gibt – gemeinsam für Story (DOM) und Teilen-Grafiken (Canvas). */
export type SlideKind =
  | 'intro'
  | 'firstCall'
  | 'minutes'
  | 'calls'
  | 'topContact'
  | 'topList'
  | 'durationKing'
  | 'longestCall'
  | 'clock'
  | 'months'
  | 'streak'
  | 'missed'
  | 'personality'
  | 'summary'

export interface SlideDef {
  kind: SlideKind
  theme: Theme
  decor: Decor
  /** Anzeigedauer in ms (0 = kein automatisches Weiterblättern) */
  duration: number
  /** Kurzer Name für Galerie & Dateinamen */
  label: string
}

const def = (kind: SlideKind, theme: Theme, decor: Decor, duration: number, label: string): SlideDef => ({
  kind,
  theme,
  decor,
  duration,
  label,
})

export function buildSlides(s: WrappedStats): SlideDef[] {
  const slides: SlideDef[] = [def('intro', THEMES.indigo, 'rings', 5200, 'Intro')]
  const t = s.totals
  if (s.firstCall) slides.push(def('firstCall', THEMES.cream, 'cord', 6500, 'Erster Anruf'))
  if (t.seconds > 0) slides.push(def('minutes', THEMES.tangerine, 'waves', 8000, 'Minuten'))
  if (t.calls > 0) slides.push(def('calls', THEMES.mint, 'dots', 8000, 'Gespräche'))
  if (s.topByCount[0]) slides.push(def('topContact', THEMES.pink, 'sunburst', 8500, 'Nummer 1'))
  if (s.topByCount.length >= 3) slides.push(def('topList', THEMES.neon, 'grid', 8500, 'Top 5'))
  if (s.topByDuration[0]) slides.push(def('durationKing', THEMES.cobalt, 'rings', 8000, 'Gesprächszeit'))
  if (s.longestCall && s.longestCall.record.duration >= 60) slides.push(def('longestCall', THEMES.red, 'cord', 8000, 'Längstes Gespräch'))
  if (t.calls >= 10) slides.push(def('clock', THEMES.lilac, 'sparkles', 8500, 'Uhrzeit'))
  if (t.calls >= 10 && s.monthCalls.filter((m) => m > 0).length >= 2) slides.push(def('months', THEMES.sun, 'dots', 8500, 'Monate'))
  if (Math.max(s.longestStreak.days, s.contactStreak?.days ?? 0) >= 3) slides.push(def('streak', THEMES.forest, 'sparkles', 7500, 'Serie'))
  if (t.missed >= 3) slides.push(def('missed', THEMES.sky, 'rings', 7500, 'Verpasst'))
  if (t.calls >= 5) slides.push(def('personality', THEMES.neon, 'sunburst', 9000, 'Telefon-Typ'))
  slides.push(def('summary', THEMES.indigo, 'blobs', 0, 'Zusammenfassung'))
  return slides
}

/** Name für geteilte Grafiken: Nummern immer maskiert, Namen optional anonymisiert. */
export function shareName(c: Contact, anonymize: boolean): string {
  if (!c.hasName) return maskNumber(c.number)
  return anonymize ? anonymizeName(c.name) : c.name
}

export function periodLabel(s: WrappedStats): string {
  return s.year === null ? 'Alle Jahre' : String(s.year)
}
