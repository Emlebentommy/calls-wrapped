import { useRef, useState, type DragEvent } from 'react'
import type { ImportSummary } from '../lib/parsers'
import { ChevronLeft, LockIcon, PhoneIcon, UploadIcon } from './icons'
import { Reveal } from './motion'

interface Props {
  onBack: () => void
  onFiles: (files: File[]) => Promise<ImportSummary | void>
  onDemo: () => void
}

type Tab = 'android' | 'iphone' | 'other'

function Guide({ tab }: { tab: Tab }) {
  if (tab === 'android')
    return (
      <div className="guide">
        <ol>
          <li>
            Installiere die kostenlose App <b>„SMS Backup &amp; Restore“</b> (SyncTech) aus dem Google Play Store.
          </li>
          <li>
            Tippe auf <b>„Backup erstellen“</b>, wähle nur <b>„Anrufe“</b> aus und speichere lokal auf dem Handy (oder in Google Drive).
          </li>
          <li>
            Öffne Calls Wrapped auf dem Handy und wähle rechts die Datei <code>calls-….xml</code> aus – meist im Ordner{' '}
            <code>SMSBackupRestore</code>.
          </li>
        </ol>
        <p className="hint">
          💡 Android speichert oft nur die letzten 500–1.000 Anrufe. Hast du mehrere Backups (z. B. automatische), wähle einfach alle
          gleichzeitig aus – doppelte Einträge werden automatisch erkannt.
        </p>
      </div>
    )
  if (tab === 'iphone')
    return (
      <div className="guide">
        <p>
          Apple lässt Apps leider nicht direkt auf die Anrufliste zugreifen. So kommst du trotzdem dran:
        </p>
        <ol>
          <li>
            <b>Mit einem Mac (am einfachsten):</b> Ist dein Mac mit derselben Apple-ID angemeldet, liegt die Anrufliste meist auch dort. Im
            Finder <b>„Gehe zu“ → „Gehe zum Ordner …“</b> wählen und <code>~/Library/Application Support/CallHistoryDB/</code> eingeben.
          </li>
          <li>
            Kopiere <code>CallHistory.storedata</code> und – falls vorhanden – <code>CallHistory.storedata-wal</code> auf den Schreibtisch
            und wähle <b>beide</b> hier aus. In der -wal-Datei stehen oft die neuesten Anrufe.
          </li>
          <li>
            <b>Ohne Mac:</b> Backup-Programme wie iMazing exportieren die Anrufliste als CSV-Datei – die kannst du hier direkt laden.
          </li>
        </ol>
        <p className="hint">
          💡 iPhone-Listen enthalten oft nur Nummern. Lade zusätzlich deine Kontakte als <code>.vcf</code> (Kontakte-App → Liste
          gedrückt halten → Exportieren), dann erscheinen die Namen.
        </p>
      </div>
    )
  return (
    <div className="guide">
      <p>Du hast deine Anrufliste schon als Tabelle? Wir erkennen die Spalten automatisch:</p>
      <ol>
        <li>
          <b>CSV</b> (z. B. aus Excel oder einer Anruflisten-App) mit Spalten wie <code>Name</code>, <code>Nummer</code>,{' '}
          <code>Datum</code>, <code>Dauer</code> und <code>Typ</code> (eingehend / ausgehend / verpasst). Deutsch und Englisch, Komma
          oder Semikolon – egal.
        </li>
        <li>
          <b>JSON</b>-Listen mit denselben Feldern oder eine Android-Datenbank <code>calllog.db</code>.
        </li>
        <li>
          <b>Kontakte (.vcf)</b> zusätzlich auswählen, um Nummern Namen zuzuordnen.
        </li>
      </ol>
    </div>
  )
}

export function ImportScreen({ onBack, onFiles, onDemo }: Props) {
  const [tab, setTab] = useState<Tab>(() => (/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'iphone' : 'android'))
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const handle = async (list: FileList | File[] | null) => {
    const files = list ? Array.from(list) : []
    if (!files.length) return
    setBusy(true)
    setError(null)
    try {
      await onFiles(files)
    } catch (e) {
      setError((e as Error).message || 'Die Datei konnte nicht gelesen werden.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void handle(e.dataTransfer.files)
  }

  return (
    <div className="page">
      <div className="page-bg" />
      <div className="page-inner">
        <header className="topbar">
          <button className="brand" onClick={onBack} aria-label="Zur Startseite">
            <span className="brand-mark">
              <PhoneIcon />
            </span>
            Calls Wrapped
          </button>
          <button className="btn btn-ghost btn-small" onClick={onBack}>
            <ChevronLeft width={18} /> Zurück
          </button>
        </header>

        <Reveal>
          <span className="eyebrow">Schritt 1 von 2</span>
          <h1 className="page-title">Lade deine Anrufliste</h1>
          <p className="page-lead">Wähle dein Handy für die passende Anleitung – oder lade direkt eine Datei.</p>
        </Reveal>

        <div className="import-grid">
          <Reveal delay={0.1} className="card">
            <div className="tabs" role="tablist">
              {(
                [
                  ['android', 'Android'],
                  ['iphone', 'iPhone'],
                  ['other', 'CSV & mehr'],
                ] as [Tab, string][]
              ).map(([id, label]) => (
                <button key={id} role="tab" className="chip" aria-pressed={tab === id} aria-selected={tab === id} onClick={() => setTab(id)}>
                  {label}
                </button>
              ))}
            </div>
            <Guide tab={tab} />
          </Reveal>

          <Reveal delay={0.2}>
            <label
              className={`dropzone ${over ? 'is-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={onDrop}
            >
              <input ref={input} type="file" multiple hidden onChange={(e) => void handle(e.target.files)} disabled={busy} />
              {busy ? <div className="spinner" /> : <UploadIcon />}
              <strong>{busy ? 'Wird ausgewertet …' : 'Datei auswählen oder hierher ziehen'}</strong>
              <small>Du kannst auch mehrere Dateien auf einmal wählen.</small>
              <span className="formats">
                {['XML', 'CSV', 'JSON', 'storedata', 'db', 'vcf'].map((f) => (
                  <span key={f}>{f}</span>
                ))}
              </span>
              <span className="btn btn-primary" style={{ pointerEvents: 'none' }}>
                <UploadIcon width={18} /> Datei wählen
              </span>
            </label>
            {error && (
              <div className="alert alert-error" role="alert">
                {error}
              </div>
            )}
            <p className="trust">
              <LockIcon />
              Die Auswertung passiert komplett in deinem Browser. Nichts wird hochgeladen.
            </p>
            <p className="trust" style={{ marginTop: 6 }}>
              Noch keine Datei zur Hand?{' '}
              <button className="btn btn-ghost btn-small" onClick={onDemo}>
                Demo ansehen
              </button>
            </p>
          </Reveal>
        </div>
      </div>
    </div>
  )
}
