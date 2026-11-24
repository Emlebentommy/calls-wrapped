/** Richtung bzw. Ergebnis eines Anrufs – vereinheitlicht über alle Importformate. */
export type CallDirection =
  | 'incoming'
  | 'outgoing'
  | 'missed'
  | 'rejected'
  | 'blocked'
  | 'voicemail'
  /** Richtung unbekannt (z. B. CSV ohne Typ-Spalte) */
  | 'unknown'

/** Ein einzelner Eintrag aus der Anrufliste. */
export interface CallRecord {
  /** Startzeitpunkt (Unix-Epoche in Millisekunden). */
  timestamp: number
  /** Gesprächsdauer in Sekunden (0 = nicht verbunden). */
  duration: number
  direction: CallDirection
  /** Telefonnummer bzw. Adresse, so wie sie in der Quelle steht. */
  number: string
  /** Kontaktname, falls die Quelle ihn kennt. */
  name?: string
  /** z. B. "phone", "facetime", "whatsapp" */
  service?: string
}

export type ImportSource = 'android-xml' | 'ios-sqlite' | 'csv' | 'json' | 'vcard' | 'demo'

export interface ImportResult {
  records: CallRecord[]
  source: ImportSource
  /** Menschlich lesbare Bezeichnung der Quelle, z. B. "SMS Backup & Restore (Android)". */
  sourceLabel: string
  warnings: string[]
  /** Optional: Telefonnummer → Name (aus einer vCard-Datei). */
  contacts?: Map<string, string>
}

export interface Dataset {
  records: CallRecord[]
  sources: string[]
  importedAt: number
  isDemo: boolean
}
