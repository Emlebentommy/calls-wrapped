/** Farbwelten der Story – gemeinsam genutzt von den Slides (CSS) und den Teilen-Grafiken (Canvas). */

export type Decor = 'rings' | 'cord' | 'waves' | 'blobs' | 'sparkles' | 'sunburst' | 'dots' | 'grid'

export interface Theme {
  id: string
  bg: string
  bg2: string
  fg: string
  /** Hervorhebung für Zahlen & Namen */
  accent: string
  /** Farbe für Formen/Deko */
  accent2: string
  /** Text auf Akzentflächen */
  onAccent: string
}

export const THEMES = {
  indigo: { id: 'indigo', bg: '#2a12d6', bg2: '#5b1cff', fg: '#ffffff', accent: '#d6ff3b', accent2: '#ff5fd2', onAccent: '#1a0b52' },
  tangerine: { id: 'tangerine', bg: '#ff5a1f', bg2: '#ff2e63', fg: '#1d0730', accent: '#fff3b0', accent2: '#2a12d6', onAccent: '#1d0730' },
  mint: { id: 'mint', bg: '#062a26', bg2: '#0f5248', fg: '#eafff7', accent: '#5cffc8', accent2: '#ffd23f', onAccent: '#062a26' },
  pink: { id: 'pink', bg: '#ff8fd6', bg2: '#ff5aa8', fg: '#2a0631', accent: '#2a0631', accent2: '#ffe45c', onAccent: '#ff8fd6' },
  cobalt: { id: 'cobalt', bg: '#0f2bff', bg2: '#06168f', fg: '#ffffff', accent: '#ffe14d', accent2: '#ff6b3d', onAccent: '#06168f' },
  neon: { id: 'neon', bg: '#0b0b10', bg2: '#22113f', fg: '#f6f6f6', accent: '#c6ff00', accent2: '#9b6bff', onAccent: '#0b0b10' },
  cream: { id: 'cream', bg: '#fff1dc', bg2: '#ffd7b3', fg: '#1d0e0b', accent: '#ff3b2f', accent2: '#2541ff', onAccent: '#fff1dc' },
  lilac: { id: 'lilac', bg: '#bfaeff', bg2: '#8f7bff', fg: '#160a3a', accent: '#160a3a', accent2: '#ffffff', onAccent: '#bfaeff' },
  forest: { id: 'forest', bg: '#0d3a2d', bg2: '#16614a', fg: '#fff4ea', accent: '#ffb38a', accent2: '#ff6bd6', onAccent: '#0d3a2d' },
  red: { id: 'red', bg: '#e8112d', bg2: '#a3001f', fg: '#fff5f5', accent: '#ffe7a3', accent2: '#1a0033', onAccent: '#a3001f' },
  sky: { id: 'sky', bg: '#7fd3ff', bg2: '#3aa0ff', fg: '#071a3d', accent: '#071a3d', accent2: '#ffffff', onAccent: '#7fd3ff' },
  sun: { id: 'sun', bg: '#ffd400', bg2: '#ff9f00', fg: '#1b1300', accent: '#1b1300', accent2: '#ff3d7f', onAccent: '#ffd400' },
} satisfies Record<string, Theme>

export type ThemeId = keyof typeof THEMES
