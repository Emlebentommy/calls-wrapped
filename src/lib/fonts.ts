import unboundedLatin from '@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2'
import unboundedLatinExt from '@fontsource-variable/unbounded/files/unbounded-latin-ext-wght-normal.woff2'
import groteskLatin from '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2'
import groteskLatinExt from '@fontsource-variable/space-grotesk/files/space-grotesk-latin-ext-wght-normal.woff2'

/** Schriftnamen – überall (CSS & Canvas) dieselben. */
export const DISPLAY = 'Unbounded'
export const TEXT = 'Space Grotesk'

const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const LATIN_EXT =
  'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'

let ready: Promise<void> | null = null

/** Lädt die Schriften einmalig über die FontFace-API (auch für Canvas nötig). */
export function loadFonts(): Promise<void> {
  if (ready) return ready
  const defs: [string, string, string][] = [
    [DISPLAY, unboundedLatin, LATIN],
    [DISPLAY, unboundedLatinExt, LATIN_EXT],
    [TEXT, groteskLatin, LATIN],
    [TEXT, groteskLatinExt, LATIN_EXT],
  ]
  ready = Promise.all(
    defs.map(async ([family, url, range]) => {
      const face = new FontFace(family, `url(${url}) format('woff2')`, {
        weight: family === DISPLAY ? '200 900' : '300 700',
        unicodeRange: range,
        display: 'swap',
      })
      document.fonts.add(face)
      try {
        await face.load()
      } catch {
        /* Fallback-Schrift wird verwendet */
      }
    }),
  ).then(() => undefined)
  return ready
}
