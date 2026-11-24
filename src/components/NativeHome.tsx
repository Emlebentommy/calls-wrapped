import type { PermissionState } from '@capacitor/core'
import { CheckIcon, LockIcon, PhoneIcon, SettingsIcon } from './icons'
import { Reveal } from './motion'

interface Props {
  year: number
  permission: PermissionState | 'unknown'
  busy: boolean
  error: string | null
  onGrant: () => void
  onOpenSettings: () => void
  onPrivacy: () => void
  onImprint: () => void
}

/**
 * Startseite der Android-App: erklärt vor der Systemabfrage, welche Daten gelesen
 * werden (wie von Google Play für sensible Berechtigungen verlangt), und holt die
 * Freigabe für den Anrufverlauf (und optional die Kontakte) ein.
 */
export function NativeHome({ year, permission, busy, error, onGrant, onOpenSettings, onPrivacy, onImprint }: Props) {
  const blocked = permission === 'denied'
  return (
    <div className="page native-home">
      <div className="page-bg">
        <div className="blob" style={{ width: 360, height: 360, background: '#ff5fd2', right: -160, top: 40, animation: 'd-blob 16s ease-in-out infinite alternate' }} />
        <div className="blob" style={{ width: 300, height: 300, background: '#d6ff3b', left: -140, bottom: -60, opacity: 0.22, animation: 'd-blob 18s ease-in-out infinite alternate-reverse' }} />
      </div>
      <div className="page-inner">
        <header className="topbar">
          <span className="brand">
            <span className="brand-mark">
              <PhoneIcon />
            </span>
            Calls Wrapped
          </span>
        </header>

        <Reveal delay={0.05}>
          <span className="eyebrow">Dein Jahresrückblick {year}</span>
        </Reveal>
        <h1 className="hero-title native-title">
          <Reveal as="span" delay={0.1}>
            Dein Jahr{' '}
          </Reveal>
          <Reveal as="span" delay={0.18} className="accent">
            am Telefon
          </Reveal>
        </h1>
        <Reveal as="p" className="hero-lead" delay={0.3}>
          Mit wem hast du am häufigsten telefoniert? Mit wem am längsten? Und wer hält den Rekord? Dein Anrufverlauf wird zur animierten Story – zum
          Anschauen und Teilen.
        </Reveal>

        <Reveal delay={0.4} className="card consent">
          <h2>Bevor es losgeht</h2>
          <p>Für dein Wrapped braucht die App einmalig Zugriff auf deinen Anrufverlauf – und, wenn du magst, auf deine Kontakte. Gelesen wird nur:</p>
          <ul>
            <li>
              <CheckIcon />
              <span>
                Anrufe aus <b>{year}</b> – keine anderen Jahre
              </span>
            </li>
            <li>
              <CheckIcon />
              <span>Datum, Uhrzeit, Dauer und Art (ein-/ausgehend, verpasst)</span>
            </li>
            <li>
              <CheckIcon />
              <span>Nummer und den gespeicherten Kontaktnamen</span>
            </li>
            <li>
              <CheckIcon />
              <span>
                Aus den Kontakten: Name und Profilbild – nur für Nummern aus deinem Anrufverlauf <small>(optional)</small>
              </span>
            </li>
          </ul>
          <p className="consent-privacy">
            <LockIcon />
            <span>Alles wird nur auf deinem Handy ausgewertet. Nichts wird hochgeladen oder dauerhaft gespeichert.</span>
          </p>

          {blocked ? (
            <>
              <div className="alert alert-warn" role="status">
                Der Zugriff wurde abgelehnt. Du kannst ihn in den Einstellungen unter „Berechtigungen → Anrufliste“ erlauben.
              </div>
              <button className="btn btn-primary btn-block" onClick={onOpenSettings}>
                <SettingsIcon width={20} /> Einstellungen öffnen
              </button>
            </>
          ) : (
            <button className="btn btn-primary btn-block" onClick={onGrant} disabled={busy} style={{ minHeight: 60, fontSize: 18 }}>
              {busy ? <span className="spinner small" /> : <PhoneIcon width={20} />}
              {busy ? 'Anrufe werden gelesen …' : permission === 'granted' ? 'Weiter zu meinem Wrapped' : 'Anrufverlauf freigeben'}
            </button>
          )}
          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}
        </Reveal>

        <footer className="native-footer">
          <button onClick={onPrivacy}>Datenschutz</button>
          <span aria-hidden>·</span>
          <button onClick={onImprint}>Impressum</button>
        </footer>
      </div>
    </div>
  )
}
