import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import type { SlideDef } from '../lib/slides'
import type { WrappedStats } from '../lib/stats'
import { canvasToBlob, cardFileName, renderCard, shareText, type CardFormat } from '../lib/share/cards'
import { canCopyImage, canShareFiles, copyImage, hasHostDownloads, isMobileDevice, saveFile, shareFiles, type ShareOutcome } from '../lib/share/share'
import { BRANDS, CloseIcon, CopyIcon, DownloadIcon, ShareIcon, type BrandId } from './icons'

interface Props {
  stats: WrappedStats
  slide: SlideDef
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

const INTENTS: Partial<Record<BrandId, (text: string, url: string) => string>> = {
  whatsapp: (t, u) => `https://wa.me/?text=${encodeURIComponent(u ? `${t} ${u}` : t)}`,
  x: (t, u) => `https://x.com/intent/post?text=${encodeURIComponent(t)}${u ? `&url=${encodeURIComponent(u)}` : ''}`,
  facebook: (t, u) => (u ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}` : `https://www.facebook.com/?text=${encodeURIComponent(t)}`),
  telegram: (t, u) => `https://t.me/share/url?url=${encodeURIComponent(u || ' ')}&text=${encodeURIComponent(t)}`,
}

export function ShareSheet({ stats, slide, anonymize, onAnonymize, onClose, toast }: Props) {
  const [format, setFormat] = useState<CardFormat>('story')
  const [result, setResult] = useState<{ key: string; file: File } | null>(null)
  const key = `${slide.kind}|${format}|${anonymize}`
  const file = result?.key === key ? result.file : null
  const [busy, setBusy] = useState(false)
  const nativeShare = useMemo(() => canShareFiles(), [])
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

  const report = (res: ShareOutcome) => {
    if (res === 'downloaded') toast('Bild gespeichert.')
    else if (res === 'failed') toast('Speichern hat hier nicht geklappt – halte das Bild gedrückt, um es zu sichern.')
  }

  const share = async (brand?: BrandId) => {
    if (!file) return
    setBusy(true)
    try {
      if (nativeShare) {
        if (brand) toast(`Wähle im nächsten Schritt ${BRANDS[brand].label} aus.`)
        report(await shareFiles([file], text))
        return
      }
      const res = await saveFile(file, file.name)
      if (res !== 'downloaded') return report(res)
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

  const copy = async () => {
    if (!file) return
    const res = await copyImage(file)
    toast(res === 'copied' ? 'Bild in die Zwischenablage kopiert.' : 'Kopieren wird hier leider nicht unterstützt.')
  }

  const brands: BrandId[] = ['instagram', 'whatsapp', 'tiktok', 'snapchat', 'facebook', 'x', 'telegram']

  return (
    <AnimatePresence>
      <motion.div key="bd" className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div
        key="sheet"
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Grafik teilen"
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 60, opacity: 0 }}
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

        <div className="share-actions">
          <button className="btn btn-primary" onClick={() => share()} disabled={!file || busy}>
            <ShareIcon width={20} /> {nativeShare ? 'Teilen …' : 'Bild speichern'}
          </button>
          {nativeShare ? (
            <button className="btn btn-ghost" onClick={() => file && void saveFile(file, file.name).then(report)} disabled={!file}>
              <DownloadIcon width={20} /> Speichern
            </button>
          ) : (
            <button className="btn btn-ghost" onClick={() => void navigator.clipboard?.writeText(text).then(() => toast('Text kopiert.'))}>
              <CopyIcon width={20} /> Text kopieren
            </button>
          )}
          <button className="btn btn-ghost" onClick={copy} disabled={!file || !canCopyImage()}>
            <CopyIcon width={20} /> Bild kopieren
          </button>
        </div>

        <div className="social-row">
          {brands.map((id) => {
            const b = BRANDS[id]
            return (
              <button key={id} className="social-btn" onClick={() => share(id)} disabled={!file || busy} aria-label={`Auf ${b.label} teilen`} title={b.label}>
                <span className="ic" style={{ background: b.color, color: 'dark' in b ? '#000' : '#fff' }}>
                  <b.Icon />
                </span>
                <span className="lbl">{b.label}</span>
              </button>
            )
          })}
        </div>
        {__SINGLE_FILE__ && !hasHostDownloads() && (
          <p className="share-hint">Klappt Speichern hier nicht? Halte das Bild gedrückt (bzw. Rechtsklick) und wähle „Bild sichern“.</p>
        )}
        <p className="share-hint">
          {nativeShare
            ? 'Tippe auf eine App oder „Teilen …“ – dein Handy öffnet das Teilen-Menü mit der fertigen Grafik.'
            : mobile
              ? 'Dein Browser kann Bilder nicht direkt teilen. Speichere das Bild und lade es in der App hoch.'
              : 'Am Computer wird das Bild gespeichert und die Plattform geöffnet – füge das Bild dort einfach ein.'}
        </p>
      </motion.div>
    </AnimatePresence>
  )
}
