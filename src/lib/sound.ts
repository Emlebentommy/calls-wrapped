/**
 * Soundeffekte der Story – komplett mit der Web Audio API erzeugt, ohne Audiodateien.
 *
 * Kette: Effekt → (trocken | Hall) → Kompressor → Master (stumm/Pause) → Lautsprecher.
 * Musik kann später als eigener Bus neben dem Effekt-Bus dazukommen.
 */

export type SfxName =
  | 'whoosh'
  | 'swish'
  | 'pop'
  | 'tick'
  | 'clack'
  | 'ding'
  | 'thump'
  | 'ring'
  | 'notify'
  | 'drumroll'
  | 'tada'
  | 'confetti'
  | 'sparkle'
  | 'blip'
  | 'rise'
  | 'buzz'
  | 'outro'

export interface SfxOptions {
  /** Tonhöhe als Faktor (1 = normal) */
  pitch?: number
  /** Lautstärke als Faktor (1 = normal) */
  gain?: number
  /** Dauer in Sekunden (Trommelwirbel, Anstieg, Vibration, Funkeln) */
  duration?: number
  /** Halbtöne über C5 (für „blip“) */
  note?: number
}

/** Alles, was ein Effekt zum Erzeugen braucht – live oder offline (Hörprobe). */
export interface SfxKit {
  ac: BaseAudioContext
  dry: AudioNode
  wet: AudioNode
  noise: AudioBuffer
  onSource?: (n: AudioScheduledSourceNode) => void
}

/** Stufen der Dur-Pentatonik in Halbtönen – klingt in jeder Reihenfolge harmonisch. */
export function pentatonic(step: number): number {
  const scale = [0, 2, 4, 7, 9]
  return scale[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)
}

function lcg(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function noiseBuffer(ac: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ac.sampleRate * 1.5)
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const d = buf.getChannelData(0)
  const rand = lcg(12345)
  for (let i = 0; i < len; i++) d[i] = rand() * 2 - 1
  return buf
}

/** Kleiner, heller Raumhall (synthetische Impulsantwort). */
function impulse(ac: BaseAudioContext, seconds = 1.5): AudioBuffer {
  const len = Math.floor(ac.sampleRate * seconds)
  const buf = ac.createBuffer(2, len, ac.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    const rand = lcg(777 + ch * 31)
    for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 3.2)
  }
  return buf
}

/** Baut Hall, Kompressor und Busse und hängt sie an `out`. */
export function buildKit(ac: BaseAudioContext, out: AudioNode): SfxKit {
  const comp = ac.createDynamicsCompressor()
  comp.threshold.value = -16
  comp.knee.value = 10
  comp.ratio.value = 3.5
  comp.attack.value = 0.004
  comp.release.value = 0.2
  // Begrenzer dahinter: fängt Spitzen ab, wenn viele Effekte zusammenfallen
  const limiter = ac.createDynamicsCompressor()
  limiter.threshold.value = -4
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.001
  limiter.release.value = 0.08
  // Der Begrenzer hebt den Pegel automatisch an – etwas Luft nach oben lassen
  const trim = ac.createGain()
  trim.gain.value = 0.8
  comp.connect(limiter)
  limiter.connect(trim)
  trim.connect(out)

  const dry = ac.createGain()
  dry.gain.value = 0.9
  dry.connect(comp)

  const verb = ac.createConvolver()
  verb.buffer = impulse(ac)
  const verbOut = ac.createGain()
  verbOut.gain.value = 0.3
  verb.connect(verbOut)
  verbOut.connect(comp)
  const wet = ac.createGain()
  wet.connect(verb)

  return { ac, dry, wet, noise: noiseBuffer(ac) }
}

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

function route(k: SfxKit, node: AudioNode, wet = 0) {
  node.connect(k.dry)
  if (wet > 0) {
    const send = k.ac.createGain()
    send.gain.value = wet
    node.connect(send)
    send.connect(k.wet)
  }
}

/** Hüllkurve: schnell rein, exponentiell raus (optional mit Haltezeit). */
function envelope(param: AudioParam, t: number, peak: number, attack: number, decay: number, hold = 0) {
  param.setValueAtTime(0.0001, t)
  param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  if (hold > 0) param.setValueAtTime(Math.max(0.0002, peak), t + attack + hold)
  param.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay)
}

interface ToneOpts {
  type?: OscillatorType
  f: number
  /** Zielfrequenz (Glissando) */
  f1?: number
  glide?: number
  a?: number
  hold?: number
  d: number
  g: number
  wet?: number
}

function tone(k: SfxKit, t: number, o: ToneOpts) {
  const osc = k.ac.createOscillator()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.f, t)
  const a = o.a ?? 0.005
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glide ?? a + (o.hold ?? 0) + o.d))
  const env = k.ac.createGain()
  envelope(env.gain, t, o.g, a, o.d, o.hold)
  osc.connect(env)
  route(k, env, o.wet)
  osc.start(t)
  osc.stop(t + a + (o.hold ?? 0) + o.d + 0.05)
  k.onSource?.(osc)
}

interface NoiseOpts {
  filter: BiquadFilterType
  f: number
  f1?: number
  q?: number
  a?: number
  hold?: number
  d: number
  g: number
  wet?: number
}

function noise(k: SfxKit, t: number, o: NoiseOpts) {
  const src = k.ac.createBufferSource()
  src.buffer = k.noise
  src.loop = true
  const a = o.a ?? 0.005
  const total = a + (o.hold ?? 0) + o.d
  const filter = k.ac.createBiquadFilter()
  filter.type = o.filter
  filter.Q.value = o.q ?? 1
  filter.frequency.setValueAtTime(o.f, t)
  if (o.f1) filter.frequency.exponentialRampToValueAtTime(o.f1, t + total)
  const env = k.ac.createGain()
  envelope(env.gain, t, o.g, a, o.d, o.hold)
  src.connect(filter)
  filter.connect(env)
  route(k, env, o.wet)
  src.start(t, Math.random() * 1.2)
  src.stop(t + total + 0.05)
  k.onSource?.(src)
}

// ---------------------------------------------------------------------------
// Die Effekte
// ---------------------------------------------------------------------------

/** Erzeugt einen Effekt zum Zeitpunkt `t` (Sekunden im AudioContext). */
export function voice(k: SfxKit, name: SfxName, t: number, o: SfxOptions = {}): void {
  const p = o.pitch ?? 1
  const g = o.gain ?? 1
  switch (name) {
    // Slide-Wechsel: weiches Rauschen, das nach oben wischt
    case 'whoosh':
      noise(k, t, { filter: 'bandpass', f: 380 * p, f1: 2600 * p, q: 0.9, a: 0.13, d: 0.3, g: 0.3 * g, wet: 0.25 })
      break
    // Text fliegt rein: kurzer, heller Wisch
    case 'swish':
      noise(k, t, { filter: 'bandpass', f: 1800 * p, f1: 5200 * p, q: 1.3, a: 0.05, d: 0.2, g: 0.12 * g, wet: 0.2 })
      break
    // Avatar/Badge springt auf
    case 'pop':
      tone(k, t, { f: 640 * p, f1: 250 * p, glide: 0.09, a: 0.004, d: 0.14, g: 0.2 * g })
      noise(k, t, { filter: 'highpass', f: 3500, a: 0.001, d: 0.02, g: 0.05 * g })
      break
    // Zähler rattert
    case 'tick':
      tone(k, t, { type: 'triangle', f: 1850 * p, a: 0.001, d: 0.03, g: 0.085 * g })
      break
    // Stoppuhr: mechanisches Klacken
    case 'clack':
      noise(k, t, { filter: 'bandpass', f: 3200 * p, q: 5, a: 0.001, d: 0.025, g: 0.3 * g })
      tone(k, t, { type: 'square', f: 2400 * p, a: 0.001, d: 0.012, g: 0.014 * g })
      break
    // Zahl steht: Glöckchen
    case 'ding': {
      const f = 1046.5 * p
      const partials: [number, number, number][] = [
        [1, 0.14, 1.1],
        [2.01, 0.05, 0.55],
        [3.02, 0.025, 0.28],
      ]
      for (const [m, gg, d] of partials) tone(k, t, { f: f * m, a: 0.003, d, g: gg * g, wet: 0.35 })
      break
    }
    // Großer Auftritt: tiefer, weicher Schlag
    case 'thump':
      tone(k, t, { f: 150 * p, f1: 46 * p, glide: 0.28, a: 0.004, d: 0.42, g: 0.36 * g })
      // Obertöne, damit der Schlag auch aus kleinen Handylautsprechern kommt
      tone(k, t, { f: 320 * p, f1: 120 * p, glide: 0.2, a: 0.003, d: 0.22, g: 0.12 * g })
      noise(k, t, { filter: 'lowpass', f: 900, a: 0.002, d: 0.07, g: 0.12 * g })
      break
    // Intro: modernes „Ring-Ring“ als Marimba-Triller
    case 'ring': {
      const notes = [1318.5, 1046.5]
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < 6; i++) {
          const tt = t + r * 0.62 + i * 0.075
          const f = notes[i % 2] * p
          tone(k, tt, { f, a: 0.003, d: 0.28, g: 0.1 * g, wet: 0.25 })
          tone(k, tt, { f: f * 4, a: 0.002, d: 0.04, g: 0.022 * g })
        }
      }
      break
    }
    // Eingehender Anruf: „Ding-Dong“
    case 'notify':
      ;[1174.7, 880].forEach((f, i) => {
        tone(k, t + i * 0.14, { f: f * p, a: 0.004, d: 0.5, g: 0.12 * g, wet: 0.35 })
        tone(k, t + i * 0.14, { f: f * p * 2.01, a: 0.003, d: 0.18, g: 0.03 * g })
      })
      break
    // Spannung vor der Auflösung
    case 'drumroll': {
      const step = 0.045
      const n = Math.max(4, Math.floor((o.duration ?? 1.2) / step))
      for (let i = 0; i < n; i++) {
        const x = i / (n - 1)
        const tt = t + i * step + (i % 2 ? 0.004 : 0)
        noise(k, tt, { filter: 'bandpass', f: 1700, q: 0.8, a: 0.001, d: 0.07, g: (0.025 + 0.15 * x * x) * g })
        if (i % 4 === 0) tone(k, tt, { f: 95, f1: 70, glide: 0.1, a: 0.002, d: 0.12, g: (0.05 + 0.12 * x) * g })
      }
      break
    }
    // Auflösung: Dur-Akkord mit Becken
    case 'tada': {
      const chord = [523.25, 659.25, 783.99, 1046.5]
      chord.forEach((f, i) => {
        tone(k, t + i * 0.045, { type: 'triangle', f: f * p, a: 0.008, d: 1.1, g: 0.085 * g, wet: 0.4 })
        tone(k, t + i * 0.045, { f: f * 2 * p, a: 0.004, d: 0.5, g: 0.035 * g, wet: 0.4 })
      })
      noise(k, t, { filter: 'highpass', f: 5500, a: 0.004, d: 1.1, g: 0.06 * g, wet: 0.3 })
      tone(k, t, { f: 120, f1: 50, glide: 0.25, a: 0.003, d: 0.35, g: 0.3 * g })
      break
    }
    // Konfetti-Kanone
    case 'confetti':
      noise(k, t, { filter: 'bandpass', f: 1300, q: 0.7, a: 0.002, d: 0.1, g: 0.24 * g })
      tone(k, t, { f: 190, f1: 65, glide: 0.14, a: 0.002, d: 0.18, g: 0.28 * g })
      voice(k, 'sparkle', t + 0.06, { gain: g, duration: 0.8 })
      break
    // Funkeln: zufällige hohe Glöckchen
    case 'sparkle': {
      const spread = o.duration ?? 0.7
      for (let i = 0; i < 9; i++) {
        const f = (2200 + Math.random() * 2400) * p
        tone(k, t + Math.random() * spread, { f, a: 0.002, d: 0.22, g: 0.035 * g, wet: 0.5 })
      }
      break
    }
    // Melodischer Punkt (Balken, Listen)
    case 'blip': {
      const f = 523.25 * Math.pow(2, (o.note ?? 0) / 12) * p
      tone(k, t, { f, a: 0.004, d: 0.22, g: 0.09 * g, wet: 0.25 })
      tone(k, t, { type: 'triangle', f: f * 2, a: 0.003, d: 0.08, g: 0.02 * g })
      break
    }
    // Ring/Balken füllt sich: Ton, der ansteigt
    case 'rise': {
      const d = o.duration ?? 1.2
      tone(k, t, { type: 'triangle', f: 260 * p, f1: 820 * p, glide: d, a: d * 0.3, hold: d * 0.55, d: d * 0.3, g: 0.05 * g, wet: 0.3 })
      tone(k, t, { f: 520 * p, f1: 1640 * p, glide: d, a: d * 0.3, hold: d * 0.55, d: d * 0.3, g: 0.015 * g })
      break
    }
    // Verpasster Anruf: Handy vibriert
    case 'buzz': {
      const d = o.duration ?? 0.5
      const osc = k.ac.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = 118 * p
      const lp = k.ac.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 600
      const trem = k.ac.createGain()
      trem.gain.value = 0.55
      const lfo = k.ac.createOscillator()
      lfo.frequency.value = 26
      const depth = k.ac.createGain()
      depth.gain.value = 0.45
      lfo.connect(depth)
      depth.connect(trem.gain)
      const env = k.ac.createGain()
      envelope(env.gain, t, 0.16 * g, 0.01, 0.06, d)
      osc.connect(lp)
      lp.connect(trem)
      trem.connect(env)
      route(k, env)
      osc.start(t)
      lfo.start(t)
      osc.stop(t + d + 0.12)
      lfo.stop(t + d + 0.12)
      k.onSource?.(osc)
      k.onSource?.(lfo)
      break
    }
    // Zusammenfassung: warmer Schlussakkord
    case 'outro': {
      const chord = [261.63, 329.63, 392, 493.88, 587.33]
      for (const f of chord) {
        tone(k, t, { type: 'triangle', f: f * p, a: 0.3, d: 2.2, g: 0.045 * g, wet: 0.5 })
        tone(k, t, { f: f * 2 * p, a: 0.25, d: 1.6, g: 0.015 * g, wet: 0.5 })
      }
      voice(k, 'sparkle', t + 0.15, { gain: 0.8 * g, duration: 1 })
      break
    }
  }
}

// ---------------------------------------------------------------------------
// Wiedergabe in der App
// ---------------------------------------------------------------------------

/** Mindestabstand je Effekt, damit schnelle Folgen nicht zu einem Brei werden. */
const MIN_GAP: Partial<Record<SfxName, number>> = {
  tick: 0.03,
  clack: 0.018,
  pop: 0.03,
  blip: 0.025,
  swish: 0.08,
  whoosh: 0.12,
  sparkle: 0.1,
  ding: 0.08,
}

const MUTE_KEY = 'calls-wrapped:sound-off'

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

interface Cue {
  dry: GainNode
  wet: GainNode
  sources: Set<AudioScheduledSourceNode>
}

class SfxEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private kit: SfxKit | null = null
  private cues = new Set<Cue>()
  private last = new Map<SfxName, number>()
  private muted = readMuted()
  private paused = false
  private listeners = new Set<() => void>()

  isMuted = (): boolean => this.muted

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  /** Startet die Audio-Ausgabe. Muss aus einer Nutzeraktion heraus aufgerufen werden (Autoplay-Regeln). */
  unlock(): void {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AC) return
        const ctx = new AC({ latencyHint: 'interactive' })
        const master = ctx.createGain()
        master.gain.value = this.audible() ? 1 : 0
        master.connect(ctx.destination)
        this.ctx = ctx
        this.master = master
        this.kit = buildKit(ctx, master)
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) void ctx.suspend().catch(() => {})
          else void ctx.resume().catch(() => {})
        })
      }
      if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume().catch(() => {})
    } catch {
      /* ohne Ton weiter */
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    try {
      if (muted) localStorage.setItem(MUTE_KEY, '1')
      else localStorage.removeItem(MUTE_KEY)
    } catch {
      /* ignorieren */
    }
    if (muted) this.stopAll()
    this.apply()
    this.listeners.forEach((fn) => fn())
  }

  /** Story pausiert (gedrückt halten, Teilen-Menü …): stumm, aber im Takt bleiben. */
  setPaused(paused: boolean): void {
    this.paused = paused
    this.apply()
  }

  play(name: SfxName, o?: SfxOptions): void {
    const { ctx, kit } = this
    if (!ctx || !kit || !this.audible() || ctx.state !== 'running') return
    const now = ctx.currentTime
    const gap = MIN_GAP[name]
    if (gap && now - (this.last.get(name) ?? -1) < gap) return
    this.last.set(name, now)

    const cue: Cue = { dry: ctx.createGain(), wet: ctx.createGain(), sources: new Set() }
    cue.dry.connect(kit.dry)
    cue.wet.connect(kit.wet)
    this.cues.add(cue)
    const local: SfxKit = {
      ...kit,
      dry: cue.dry,
      wet: cue.wet,
      onSource: (n) => {
        cue.sources.add(n)
        n.onended = () => {
          cue.sources.delete(n)
          if (cue.sources.size === 0) this.cues.delete(cue)
        }
      },
    }
    try {
      voice(local, name, now + 0.005, o)
    } catch {
      this.cues.delete(cue)
    }
  }

  /** Laufende Effekte kurz ausblenden und beenden (z. B. beim Weiterblättern). */
  stopAll(): void {
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    for (const cue of this.cues) {
      cue.dry.gain.setTargetAtTime(0, now, 0.012)
      cue.wet.gain.setTargetAtTime(0, now, 0.012)
      for (const s of cue.sources) {
        try {
          s.stop(now + 0.08)
        } catch {
          /* schon beendet */
        }
      }
    }
    this.cues.clear()
  }

  private audible(): boolean {
    return !this.muted && !this.paused
  }

  private apply(): void {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.audible() ? 1 : 0, this.ctx.currentTime, 0.02)
  }
}

export const sfx = new SfxEngine()
