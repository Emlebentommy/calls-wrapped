import type { PermissionState } from '@capacitor/core'
import { useMemo } from 'react'
import type { CallRecord, Dataset } from '../lib/types'
import type { Prefs } from '../lib/storage'
import { sfx } from '../lib/sound'
import { availableYears, computeStats, type YearInfo } from '../lib/stats'
import { fmt, formatShortDate } from '../lib/format'
import { Avatar } from './Avatar'
import { ChevronLeft, ContactsIcon, EyeIcon, EyeOffIcon, LockIcon, PhoneIcon, PlayIcon, SettingsIcon, TrashIcon, UploadIcon } from './icons'
import { Reveal } from './motion'

/** App: Schalter „Nur eingespeicherte Kontakte“ */
export interface SavedOnlyOption {
  on: boolean
  /** Einträge des Jahres von Nummern, die nicht eingespeichert sind */
  unsaved: number
  /** Kontakte-Berechtigung – ohne sie zählt der Name im Anrufverlauf */
  contacts: PermissionState | 'unknown'
  onChange: (on: boolean) => void
  onGrantContacts: () => void
}

interface Props {
  dataset: Dataset
  /** Einträge, die ausgewertet werden (nach Filtern) – sonst alle */
  records?: CallRecord[]
  /** App: Profilbilder aus den Kontakten */
  photos?: Map<string, string>
  savedOnly?: SavedOnlyOption
  warnings: string[]
  year: number
  onYear: (y: number) => void
  prefs: Prefs
  onPrefs: (p: Prefs) => void
  onStart: () => void
  onBack: () => void
  /** Web: andere Datei laden / Daten löschen */
  onImport?: () => void
  onClear?: () => void
  /** App: Jahre zur Auswahl (Anzahl Gespräche, null = noch unbekannt) */
  yearOptions?: { year: number; calls: number | null }[]
  /** App: Hinweis zum Datenschutz öffnen */
  onPrivacy?: () => void
  loading?: boolean
  /** Jahresauswahl anzeigen (in der App vorerst ausgeblendet) */
  showYears?: boolean
}

export function Setup({
  dataset,
  records = dataset.records,
  photos,
  savedOnly,
  warnings,
  year,
  onYear,
  prefs,
  onPrefs,
  onStart,
  onBack,
  onImport,
  onClear,
  yearOptions,
  onPrivacy,
  loading,
  showYears = true,
}: Props) {
  const native = !!yearOptions
  const years: { year: number; calls: number | null }[] = useMemo(
    () => yearOptions ?? availableYears(dataset.records).map((y: YearInfo) => ({ year: y.year, calls: y.calls })),
    [dataset, yearOptions],
  )
  // Kontakte ohne Ausblendungen berechnen, damit man sie wieder einblenden kann
  const stats = useMemo(() => computeStats(records, { year, renames: prefs.renames, photos }), [records, year, prefs.renames, photos])
  const range = useMemo(() => {
    let min = Infinity
    let max = -Infinity
    for (const r of dataset.records) {
      if (r.timestamp < min) min = r.timestamp
      if (r.timestamp > max) max = r.timestamp
    }
    return [min, max]
  }, [dataset])
  const editable = stats.contacts.filter((c) => !c.isPrivate && c.calls > 0).slice(0, 15)
  const hidden = new Set(prefs.hidden)

  const rename = (key: string, name: string) => {
    const renames = { ...prefs.renames }
    if (name.trim()) renames[key] = name.trim()
    else delete renames[key]
    onPrefs({ ...prefs, renames })
  }
  const toggleHidden = (key: string) => {
    const set = new Set(prefs.hidden)
    if (set.has(key)) set.delete(key)
    else set.add(key)
    onPrefs({ ...prefs, hidden: [...set] })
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
            <ChevronLeft width={18} /> Start
          </button>
        </header>

        <div className="setup">
          <Reveal>
            <span className="eyebrow">{dataset.isDemo ? 'Demo-Daten' : native ? `Dein Jahr ${year}` : 'Schritt 2 von 2'}</span>
            <h1 className="page-title">Alles bereit! 🎉</h1>
            <p className="page-lead">
              {native && !dataset.isDemo ? (
                <>
                  {fmt(dataset.records.length)} Einträge aus deinem Anrufverlauf {year} – ausgewertet nur auf diesem Handy.
                </>
              ) : dataset.records.length > 0 ? (
                <>
                  {fmt(dataset.records.length)} Einträge vom {formatShortDate(range[0])} bis {formatShortDate(range[1])}.
                  {dataset.sources.length > 0 && <> Quelle: {dataset.sources.join(', ')}.</>}
                </>
              ) : (
                <>Für {year} wurden keine Anrufe gefunden.</>
              )}
            </p>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="stat-row">
              <div className="card">
                <b>{fmt(stats.totals.calls)}</b>
                <span>Gespräche</span>
              </div>
              <div className="card">
                <b>{fmt(stats.totals.seconds / 60)}</b>
                <span>Minuten</span>
              </div>
              <div className="card">
                <b>{fmt(stats.totals.uniqueContacts)}</b>
                <span>Menschen</span>
              </div>
            </div>
          </Reveal>

          {warnings.length > 0 && (
            <div className="alert alert-warn" role="status">
              {warnings.slice(0, 4).join('\n')}
            </div>
          )}

          {savedOnly && <SavedOnlyCard option={savedOnly} disabled={loading} />}

          {showYears && (
            <Reveal delay={0.15}>
              <p className="section-label" style={{ marginTop: 22 }}>
                Welches Jahr?
              </p>
              <div className="year-chips">
                {years.map((y) => (
                  <button key={y.year} className="chip" aria-pressed={year === y.year} onClick={() => onYear(y.year)} disabled={loading}>
                    {y.year}
                    {y.calls !== null && <small style={{ opacity: 0.7 }}>{fmt(y.calls)}</small>}
                  </button>
                ))}
              </div>
              <p className="year-note">Dein Wrapped zeigt immer genau ein Kalenderjahr.</p>
            </Reveal>
          )}

          <Reveal delay={0.2}>
            <button
              className="btn btn-primary btn-block"
              onClick={() => {
                // Tippen auf „Starten“ gibt die Tonausgabe frei (Autoplay-Regeln)
                sfx.unlock()
                onStart()
              }}
              disabled={loading || stats.totals.calls === 0}
              style={{ minHeight: 62, fontSize: 19, marginTop: showYears ? 0 : 6 }}
            >
              <PlayIcon width={20} /> {loading ? 'Wird geladen …' : `Mein Wrapped ${year} starten`}
            </button>
            {!loading && stats.totals.calls === 0 && <p className="alert alert-warn">In {year} gibt es (noch) keine Gespräche.</p>}
          </Reveal>

          <Reveal delay={0.25}>
            <details className="more card" style={{ marginTop: 22 }}>
              <summary>Namen anpassen &amp; Kontakte ausblenden</summary>
              <p style={{ color: 'var(--muted)', margin: '4px 0 10px', lineHeight: 1.5 }}>
                Unbekannte Nummern umbenennen oder z. B. die Mailbox ausblenden. Die Änderungen bleiben nur auf diesem Gerät.
              </p>
              <div className="contact-editor">
                {editable.map((c) => (
                  <div key={c.key} className={`contact-row ${hidden.has(c.key) ? 'is-hidden' : ''}`}>
                    <Avatar name={prefs.renames[c.key] ?? c.name} seed={c.key} photo={c.photo} size={40} />
                    <input
                      defaultValue={prefs.renames[c.key] ?? (c.hasName ? c.name : '')}
                      placeholder={c.name}
                      aria-label={`Name für ${c.name}`}
                      onBlur={(e) => {
                        const v = e.target.value
                        if (v !== (prefs.renames[c.key] ?? (c.hasName ? c.name : ''))) rename(c.key, v)
                      }}
                    />
                    <button
                      className="icon-btn"
                      onClick={() => toggleHidden(c.key)}
                      aria-label={hidden.has(c.key) ? `${c.name} einblenden` : `${c.name} ausblenden`}
                      title={hidden.has(c.key) ? 'Einblenden' : 'Ausblenden'}
                    >
                      {hidden.has(c.key) ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>
                ))}
              </div>
            </details>
          </Reveal>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 22 }}>
            {onImport && (
              <button className="btn btn-ghost btn-small" onClick={onImport}>
                <UploadIcon width={16} /> Andere Datei laden
              </button>
            )}
            {onClear && !dataset.isDemo && (
              <button className="btn btn-ghost btn-small" onClick={onClear}>
                <TrashIcon width={16} /> Daten von diesem Gerät löschen
              </button>
            )}
            {onPrivacy && (
              <button className="btn btn-ghost btn-small" onClick={onPrivacy}>
                <LockIcon width={16} /> Datenschutz
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function SavedOnlyCard({ option, disabled }: { option: SavedOnlyOption; disabled?: boolean }) {
  const { on, unsaved, contacts } = option
  const calls = (n: number) => `${fmt(n)} ${n === 1 ? 'Anruf' : 'Anrufe'}`
  const hint = on
    ? unsaved > 0
      ? `${calls(unsaved)} von Nummern, die nicht in deinen Kontakten stehen, werden ignoriert.`
      : 'Alle Anrufe sind von Nummern aus deinen Kontakten.'
    : unsaved > 0
      ? `Auch ${calls(unsaved)} von Nummern, die nicht in deinen Kontakten stehen, zählen mit.`
      : 'Alle Anrufe zählen mit.'
  return (
    <Reveal delay={0.12} className="card saved-only">
      <label className="saved-only-row">
        <span className="saved-only-text">
          <b>Nur eingespeicherte Kontakte</b>
          <small>{hint}</small>
        </span>
        <span className="switch">
          <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => option.onChange(e.target.checked)} />
        </span>
      </label>
      {contacts !== 'granted' && contacts !== 'unknown' && (
        <div className="saved-only-contacts">
          <p>
            Erkannt am Namen im Anrufverlauf. Mit Zugriff auf deine Kontakte klappt das genauer – und du siehst die Profilbilder.
          </p>
          <button className="btn btn-ghost btn-small" onClick={option.onGrantContacts} disabled={disabled}>
            {contacts === 'denied' ? <SettingsIcon width={16} /> : <ContactsIcon width={16} />}
            {contacts === 'denied' ? 'In den Einstellungen erlauben' : 'Kontakte freigeben'}
          </button>
        </div>
      )}
    </Reveal>
  )
}
