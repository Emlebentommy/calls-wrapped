import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import type { SlideDef } from '../lib/slides'
import type { WrappedStats } from '../lib/stats'
import type { ShareBackend } from '../lib/share/backend'
import { canvasToBlob, cardFileName, renderCard, shareText, type CardFormat } from '../lib/share/cards'
import { hasHostDownloads, isMobileDevice, type ShareOutcome } from '../lib/share/share'
import { BRANDS, CloseIcon, CopyIcon, DownloadIcon, ShareIcon, type BrandId } from './icons'

interface Props {
  stats: WrappedStats
  slide: SlideDef
  backend: ShareBackend
  anonymize: boolean
  onAnonymize: (v: boolean) => void
  onClose: () => void
  toast: (msg: string) => void
}

function appUrl(): string {
  const { protocol, hostname, origin, pathname } = window.location
  if (!/^https?:$/.test(protocol) || hostname === 'localhost' || hostname.startsWith('127.') || hostname.endsWith('claude.ai') || hostname.endsWith('claudeusercontent.com')) return ''
  return origin + pathname
}

/** Am Computer: Plattform mit vorausgefülltem Text öffnen (das Bild wird vorher gespeichert). */
const INTENTS: Partial<Record<BrandId, (text: string, url: string) => string>> = {
  whatsapp: (t, u) => `https://wa.me/?text=${encodeURIComponent(u ? `${t} ${u}` : t)}`,
  x: (t, u) => `https://x.com/intent/post?text=${encodeURIComponent(t)}${u ? `&url=${encodeURIComponent(u)}` : ''}`,
  facebook: (t, u) => (u ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}` : `https://www.facebook.com/?text=${encodeURIComponent(t)}`),
  telegram: (t, u) => `https://t.me/share/url?url=${encodeURIComponent(u || ' ')}&text=${encodeURIComponent(t)}`,
}

const BRAND_ORDER: BrandId[] = ['instagram', 'whatsapp', 'tiktok', 'snapchat', 'facebook', 'x', 'telegram']

export function ShareSheet({ stats, slide, backend, anonymize, onAnonymize, onClose, toast }: Props) {
  const [format, setFormat] = useState<CardFormat>('story')
  const [result, setResult] = useState<{ key: string; file: File } | null>(null)
  const key = `${slide.kind}|${format}|${anonymize}`
  const file = result?.key === key ? result.file : null
  const [busy, setBusy] = useState(false)
  const native = backend.kind === 'native'
  const systemShare = backend.canShare
  const mobile = useMemo(() => isMobileDevice(), [])
  const text = shareText(slide, stats)

  // Bild (neu) erzeugen, sobald sich Format oder Anonymisierung ändern
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const canvas = await renderCard(slide, stats, { format, anonymize })
      const blob = await canvasToBlob(canvas)
      if (cancelled) return
      setResult({ key, file: new File([blob], cardFileName(slide, stats, format), { type: 'image/png' }) })
    })()
    return () => {
      cancelled = true
    }
  }, [slide, stats, format, anonymize, key])

  // Vorschau-URL direkt an die Datei koppeln, damit nie eine bereits freigegebene URL angezeigt wird
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file])
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const reportSave = (res: ShareOutcome) => {
    if (res === 'downloaded') toast(native ? 'In der Galerie gespeichert (Bilder › Calls Wrapped).' : 'Bild gespeichert.')
    else if (res === 'failed') toast(native ? 'Speichern hat nicht geklappt.' : 'Speichern hat hier nicht geklappt – halte das Bild gedrückt, um es zu sichern.')
  }

  const share = async (brand?: BrandId) => {
    if (!file) return
    setBusy(true)
    try {
      if (native) {
        if (brand && !backend.installed?.includes(brand)) toast(`${BRANDS[brand].label} ist nicht installiert – wähle eine andere App.`)
        const res = await backend.share([file], text, brand)
        if (res === 'failed') toast('Teilen hat nicht geklappt.')
        return
      }
      if (systemShare) {
        if (brand) toast(`Wähle im nächsten Schritt ${BRANDS[brand].label} aus.`)
        const res = await backend.share([file], text)
        if (res === 'downloaded') toast('Bild gespeichert.')
        else if (res === 'failed') reportSave(res)
        return
      }
      const res = await backend.save([file])
      if (res !== 'downloaded') return reportSave(res)
      const intent = brand ? INTENTS[brand] : undefined
      if (intent) {
        window.open(intent(text, appUrl()), '_blank', 'noopener')
        toast('Bild gespeichert – füge es jetzt in deinen Beitrag ein.')
      } else if (brand) {
        toast(`Bild gespeichert – lade es jetzt bei ${BRANDS[brand].label} hoch.`)
      } else {
        toast('Bild gespeichert.')
      }
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    if (!file) return
    setBusy(true)
    try {
      reportSave(await backend.save([file]))
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!file) return
    const res = await backend.copy(file)
    toast(res === 'copied' ? 'Bild in die Zwischenablage kopiert.' : 'Kopieren wird hier leider nicht unterstützt.')
  }

  // In der App: installierte Apps zuerst
  const brands = native ? [...BRAND_ORDER].sort((a, b) => Number(!!backend.installed?.includes(b)) - Number(!!backend.installed?.includes(a))) : BRAND_ORDER

  return (
    <>
      <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Grafik teilen"
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      >
        <div className="sheet-handle" />
        <div className="sheet-head">
          <h2>Teilen</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Schließen">
            <CloseIcon />
          </button>
        </div>

        <div className="share-preview">
          {url && file ? (
            <motion.img
              key={url}
              src={url}
              alt={`Vorschau: ${slide.label}`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{ aspectRatio: format === 'story' ? '9 / 16' : '4 / 5' }}
            />
          ) : (
            <div className="placeholder" style={{ aspectRatio: format === 'story' ? '9 / 16' : '4 / 5' }}>
              <div className="spinner" />
            </div>
          )}
        </div>

        <div className="share-options">
          <button className="chip" aria-pressed={format === 'story'} onClick={() => setFormat('story')}>
            Story 9:16
          </button>
          <button className="chip" aria-pressed={format === 'post'} onClick={() => setFormat('post')}>
            Post 4:5
          </button>
          <label className="switch">
            <input type="checkbox" checked={anonymize} onChange={(e) => onAnonymize(e.target.checked)} />
            Namen kürzen
          </label>
        </div>

        <div className="social-row">
          {brands.map((id) => {
            const b = BRANDS[id]
            const missing = native && !backend.installed?.includes(id)
            return (
              <button
                key={id}
                className={`social-btn ${missing ? 'is-missing' : ''}`}
                onClick={() => share(id)}
                disabled={!file || busy}
                aria-label={`Auf ${b.label} teilen${missing ? ' (nicht installiert)' : ''}`}
                title={b.label}
              >
                <span className="ic" style={{ background: b.color, color: 'dark' in b ? '#000' : '#fff' }}>
                  <b.Icon />
                </span>
                <span className="lbl">{b.label}</span>
              </button>
            )
          })}
        </div>

        <div className={`share-actions ${native ? 'is-native' : ''}`}>
          <button className="btn btn-primary" onClick={() => share()} disabled={!file || busy}>
            <ShareIcon width={20} /> {systemShare ? 'Teilen …' : 'Bild speichern'}
          </button>
          {systemShare ? (
            <button className="btn btn-ghost" onClick={save} disabled={!file || busy}>
              <DownloadIcon width={20} /> {native ? 'In Galerie speichern' : 'Speichern'}
            </button>
          ) : (
            <button className="btn btn-ghost" onClick={() => void navigator.clipboard?.writeText(text).then(() => toast('Text kopiert.'))}>
              <CopyIcon width={20} /> Text kopieren
            </button>
          )}
          {!native && (
            <button className="btn btn-ghost" onClick={copy} disabled={!file || !backend.canCopy}>
              <CopyIcon width={20} /> Bild kopieren
            </button>
          )}
        </div>

        {__SINGLE_FILE__ && !hasHostDownloads() && (
          <p className="share-hint">Klappt Speichern hier nicht? Halte das Bild gedrückt (bzw. Rechtsklick) und wähle „Bild sichern“.</p>
        )}
        <p className="share-hint">
          {native
            ? 'Tippe auf eine App – die Grafik wird direkt dorthin geteilt. In Instagram kannst du dann „Story“ wählen.'
            : systemShare
              ? 'Tippe auf eine App oder „Teilen …“ – dein Handy öffnet das Teilen-Menü mit der fertigen Grafik.'
              : mobile
                ? 'Dein Browser kann Bilder nicht direkt teilen. Speichere das Bild und lade es in der App hoch.'
                : 'Am Computer wird das Bild gespeichert und die Plattform geöffnet – füge das Bild dort einfach ein.'}
        </p>
      </motion.div>
    </>
  )
}
