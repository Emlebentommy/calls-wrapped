import type { WrappedStats } from './stats'
import { fmt, formatDuration, formatPercent } from './format'

export type PersonalityId =
  | 'marathon'
  | 'shorty'
  | 'nightowl'
  | 'earlybird'
  | 'caller'
  | 'hotline'
  | 'networker'
  | 'loyal'
  | 'elusive'
  | 'allrounder'

export interface Personality {
  id: PersonalityId
  emoji: string
  title: string
  tagline: string
  description: string
}

type Input = Omit<WrappedStats, 'personality'>

/** Für Fließtext: ab 2 Minuten auf ganze Minuten runden */
const prose = (sec: number) => (sec >= 120 ? Math.round(sec / 60) * 60 : Math.round(sec))

const DEFS: Record<PersonalityId, { emoji: string; title: string; tagline: string; text: (s: Input) => string }> = {
  marathon: {
    emoji: '🏃',
    title: 'Marathon-Talker',
    tagline: 'Wenn du telefonierst, dann richtig.',
    text: (s) =>
      `Im Schnitt dauert ein Gespräch bei dir ${formatDuration(prose(s.totals.avgSeconds), { long: true })} – andere schauen in der Zeit eine halbe Serienfolge.`,
  },
  shorty: {
    emoji: '⚡',
    title: 'Kurz & Knackig',
    tagline: 'Hallo, Info, Tschüss.',
    text: (s) =>
      `Im Schnitt dauern deine Gespräche nur ${formatDuration(prose(s.totals.avgSeconds), { long: true })}. Effizienz ist dein zweiter Vorname.`,
  },
  nightowl: {
    emoji: '🦉',
    title: 'Nachteule',
    tagline: 'Wenn andere schlafen, klingelt’s bei dir.',
    text: (s) => `${formatPercent(s.nightShare)} deiner Gesprächszeit liegt zwischen 22 und 5 Uhr.`,
  },
  earlybird: {
    emoji: '🐦',
    title: 'Early Bird',
    tagline: 'Der frühe Vogel telefoniert.',
    text: (s) => `${formatPercent(s.morningShare)} deiner Gesprächszeit liegt zwischen 5 und 9 Uhr morgens.`,
  },
  caller: {
    emoji: '📲',
    title: 'Immer am Drücker',
    tagline: 'Du wartest nicht – du wählst.',
    text: (s) => `${formatPercent(s.outgoingShare)} deiner Gespräche hast du selbst gestartet.`,
  },
  hotline: {
    emoji: '☎️',
    title: 'Die Hotline',
    tagline: 'Alle wollen mit dir reden.',
    text: (s) => `${formatPercent(1 - s.outgoingShare)} deiner Gespräche kamen von anderen. Du bist gefragt!`,
  },
  networker: {
    emoji: '🕸️',
    title: 'Netzwerk-Profi',
    tagline: 'Dein Adressbuch ist ein Netzwerk.',
    text: (s) => `Du hast mit ${fmt(s.totals.uniqueContacts)} verschiedenen Menschen telefoniert.`,
  },
  loyal: {
    emoji: '💛',
    title: 'Herzensmensch',
    tagline: 'Qualität statt Quantität.',
    text: (s) =>
      `${formatPercent(s.topShare)} deiner gesamten Gesprächszeit gehörten ${s.topByDuration[0]?.name ?? 'einer Person'}.`,
  },
  elusive: {
    emoji: '🫥',
    title: 'Schwer erreichbar',
    tagline: 'Wer dich erreichen will, braucht Geduld.',
    text: (s) => `${fmt(s.totals.missed)} Anrufe sind bei dir ins Leere gelaufen.`,
  },
  allrounder: {
    emoji: '🎯',
    title: 'Allrounder',
    tagline: 'Ausgewogen in allen Lagen.',
    text: () => 'Mal kurz, mal lang, mal morgens, mal abends – du telefonierst genau so, wie es gerade passt.',
  },
}

/** Bewertet mehrere Dimensionen und wählt die auffälligste als „Telefon-Typ“. */
export function scorePersonalities(s: Input): Record<PersonalityId, number> {
  const t = s.totals
  const avgMin = t.avgSeconds / 60
  const out = s.outgoingShare
  const missedRate = t.incoming + t.missed > 0 ? t.missed / (t.incoming + t.missed) : 0
  const enough = t.calls >= 20
  return {
    marathon: enough ? (avgMin - 4) / 8 : 0,
    shorty: enough ? (2.5 - avgMin) / 1.5 : 0,
    nightowl: enough ? s.nightShare / 0.22 : 0,
    earlybird: enough ? s.morningShare / 0.18 : 0,
    caller: Number.isNaN(out) || !enough ? 0 : (out - 0.5) / 0.14,
    hotline: Number.isNaN(out) || !enough ? 0 : (0.5 - out) / 0.14,
    networker: t.uniqueContacts / 70,
    loyal: enough ? s.topShare / 0.4 : 0,
    elusive: enough ? missedRate / 0.3 : 0,
    allrounder: 1,
  }
}

export function computePersonality(s: Input): Personality {
  const scores = scorePersonalities(s)
  let best: PersonalityId = 'allrounder'
  for (const [id, score] of Object.entries(scores) as [PersonalityId, number][]) {
    if (score > scores[best]) best = id
  }
  const d = DEFS[best]
  return { id: best, emoji: d.emoji, title: d.title, tagline: d.tagline, description: d.text(s) }
}
