import { useIsPresent } from 'motion/react'
import { createContext, useCallback, useContext, useEffect, useRef, useSyncExternalStore } from 'react'
import { sfx, type SfxName, type SfxOptions } from '../lib/sound'

/** Nur die Story spielt Töne – Vorschauen (z. B. auf der Startseite) bleiben stumm. */
export const SoundContext = createContext(false)

/** [Zeitpunkt in Sekunden ab Slide-Start, Effekt, Optionen] */
export type SfxCue = readonly [at: number, name: SfxName, opts?: SfxOptions]

/**
 * Spielt Effekte zeitlich passend zu den Animationen einer Slide.
 * Beim Weiterblättern (Slide verlässt die Bühne) werden ausstehende Effekte verworfen.
 */
export function useSfx(cues: readonly SfxCue[]): void {
  const enabled = useContext(SoundContext)
  const present = useIsPresent()
  useEffect(() => {
    if (!enabled || !present) return
    const timers = cues.map(([at, name, opts]) => window.setTimeout(() => sfx.play(name, opts), at * 1000))
    return () => timers.forEach((t) => clearTimeout(t))
    // Nur beim Auftritt der Slide planen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, present])
}

/** Für Animationen mit eigenem Takt (Zähler, Stoppuhr): spielt nur, solange die Slide aktiv ist. */
export function useSfxPlayer(): (name: SfxName, opts?: SfxOptions) => void {
  const enabled = useContext(SoundContext)
  const present = useIsPresent()
  const state = useRef({ enabled, present })
  useEffect(() => {
    state.current = { enabled, present }
  }, [enabled, present])
  return useCallback((name: SfxName, opts?: SfxOptions) => {
    if (state.current.enabled && state.current.present) sfx.play(name, opts)
  }, [])
}

/** Ton an/aus (wird auf dem Gerät gemerkt). */
export function useSoundMuted(): [boolean, (muted: boolean) => void] {
  const muted = useSyncExternalStore(sfx.subscribe, sfx.isMuted, sfx.isMuted)
  const set = useCallback((m: boolean) => {
    sfx.unlock()
    sfx.setMuted(m)
  }, [])
  return [muted, set]
}
