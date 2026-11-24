import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { SlideDef } from '../lib/slides'
import type { WrappedStats } from '../lib/stats'
import { canvasToBlob, cardFileName, renderCard } from '../lib/share/cards'
import type { ShareBackend } from '../lib/share/backend'
import { CloseIcon, ShareIcon } from './icons'

interface Props {
  stats: WrappedStats
  slides: SlideDef[]
  backend: ShareBackend
  anonymize: boolean
  onPick: (index: number) => void
  onClose: () => void
  toast: (msg: string) => void
}

/** Übersicht aller Teilen-Grafiken – einzeln oder alle auf einmal teilen. */
export function Gallery({ stats, slides, backend, anonymize, onPick, onClose, toast }: Props) {
  const shareable = slides.map((s, i) => ({ s, i })).filter(({ s }) => s.kind !== 'intro')
  const [files, setFiles] = useState<(File | null)[]>(() => shareable.map(() => null))
  const [urls, setUrls] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    const created: string[] = []
    void (async () => {
      for (let n = 0; n < shareable.length; n++) {
        const { s } = shareable[n]
        const canvas = await renderCard(s, stats, { format: 'story', anonymize })
        const blob = await canvasToBlob(canvas)
        if (cancelled) return
        const file = new File([blob], cardFileName(s, stats, 'story'), { type: 'image/png' })
        const url = URL.createObjectURL(blob)
        created.push(url)
        setFiles((f) => f.map((x, i) => (i === n ? file : x)))
        setUrls((u) => {
          const copy = [...u]
          copy[n] = url
          return copy
        })
      }
    })()
    return () => {
      cancelled = true
      created.forEach((u) => URL.revokeObjectURL(u))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats, anonymize])

  const ready = files.every(Boolean)
  const shareAll = async () => {
    const all = files.filter((f): f is File => !!f)
    const text = `Mein Calls Wrapped ${stats.year ?? ''} 📞 #CallsWrapped`
    let res = backend.canShare ? await backend.share(all, text) : 'failed'
    if (res === 'failed' && backend.kind === 'web') res = await backend.save(all, `calls-wrapped-${stats.year ?? 'alle'}.zip`)
    if (res === 'downloaded') toast(backend.kind === 'native' ? `${all.length} Karten in der Galerie gespeichert.` : `ZIP mit ${all.length} Karten gespeichert.`)
    else if (res === 'failed') toast('Teilen hat hier nicht geklappt.')
  }

  return (
    <>
      <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Alle Karten"
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        style={{ width: 'min(100%, 760px)' }}
      >
        <div className="sheet-handle" />
        <div className="sheet-head">
          <h2>Alle Karten</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Schließen">
            <CloseIcon />
          </button>
        </div>
        <div className="gallery">
          {shareable.map(({ s, i }, n) => (
            <button key={s.kind} onClick={() => onPick(i)} aria-label={`${s.label} teilen`}>
              {urls[n] ? <img src={urls[n]} alt="" /> : <div className="placeholder" style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', background: s.theme.bg }}><div className="spinner" /></div>}
              <span className="label">{s.label}</span>
            </button>
          ))}
        </div>
        <div style={{ marginTop: 16 }}>
          <button className="btn btn-primary btn-block" onClick={shareAll} disabled={!ready}>
            <ShareIcon width={20} /> {ready ? `Alle ${files.length} Karten teilen` : 'Karten werden erstellt …'}
          </button>
        </div>
      </motion.div>
    </>
  )
}
