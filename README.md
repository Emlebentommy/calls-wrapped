# 📞 Calls Wrapped

**Dein Jahr am Telefon – als animierte Story zum Teilen.**
Wie ein Jahresrückblick für Musik, nur für deine Anrufe: Mit wem hast du am häufigsten telefoniert? Mit wem am längsten? Was war dein Rekord-Gespräch? Und welcher Telefon-Typ bist du?

- 🎬 **Animierte Story** im Vollbild – tippen zum Blättern, gedrückt halten zum Pausieren
- 📊 **14 Highlights**: Minuten, Gespräche, deine Nr. 1, Top 5, meiste Gesprächszeit, längstes Gespräch, Uhrzeiten, Rekordmonat & -tag, längste Serie, verpasste Anrufe, Telefon-Typ und eine Zusammenfassung
- 📲 **Direkt teilen**: Jede Slide als Grafik für Instagram-/WhatsApp-Story (9:16) oder als Post (4:5) – über das Teilen-Menü des Handys in Instagram, WhatsApp, TikTok, Snapchat, Facebook, X, Telegram …
- 🙈 **„Namen kürzen“**: Auf geteilten Grafiken auf Wunsch nur Initialen; Telefonnummern werden immer maskiert
- 🔒 **100 % privat**: Die Auswertung läuft komplett im Browser. Es gibt keinen Server, nichts wird hochgeladen
- 📱 **Installierbar** als App auf dem Homescreen (PWA), funktioniert auch offline

## So kommst du an deine Anrufliste

### Android
1. App **„SMS Backup & Restore“** (SyncTech) aus dem Play Store installieren.
2. **Backup erstellen** → nur **Anrufe** auswählen → lokal speichern.
3. In Calls Wrapped die Datei `calls-….xml` auswählen.

> Android speichert oft nur die letzten 500–1.000 Anrufe. Hast du mehrere (automatische) Backups, wähle einfach alle gleichzeitig aus – doppelte Einträge werden erkannt und zusammengeführt.

### iPhone
Apple erlaubt Apps keinen direkten Zugriff auf die Anrufliste. Wege, die funktionieren:

1. **Über einen Mac** mit derselben Apple-ID: Im Finder *Gehe zu → Gehe zum Ordner …* → `~/Library/Application Support/CallHistoryDB/` und `CallHistory.storedata` **plus** `CallHistory.storedata-wal` auswählen (in der `-wal`-Datei stehen oft die neuesten Anrufe – sie wird automatisch eingespielt).
2. **Backup-Programme** wie iMazing exportieren die Anrufliste als CSV – die kann Calls Wrapped direkt lesen.
3. Tipp: Zusätzlich die Kontakte als **.vcf** laden (Kontakte-App → Liste gedrückt halten → Exportieren), dann bekommen reine Nummern wieder Namen.

### Andere Quellen
- **CSV** (Komma, Semikolon oder Tab; deutsche oder englische Spaltennamen wie `Name`, `Nummer`, `Datum`, `Uhrzeit`, `Dauer`, `Typ`) – Spalten, Datums- und Dauerformate werden automatisch erkannt
- **JSON**-Listen mit denselben Feldern
- **Android-Datenbank** `calllog.db`
- **vCard** (`.vcf`) zur Namens-Zuordnung

Eine Beispieldatei mit erfundenen Daten liegt unter [`tests/fixtures/calls-beispiel.xml`](tests/fixtures/calls-beispiel.xml). Ohne eigene Daten gibt es außerdem einen **Demo-Modus** (auch direkt über `…/#demo`).

## Wie wird gezählt?

| Begriff | Bedeutung |
| --- | --- |
| Gespräch | angenommener oder verbundener Anruf mit Dauer > 0 |
| Verpasst | eingehend, aber nicht angenommen (inkl. abgelehnt und Mailbox) |
| Nr. 1 | Person mit den meisten Gesprächen |
| Meiste Zeit | Person mit der längsten Gesamt-Gesprächsdauer |
| Person | Nummern mit gleichem Kontaktnamen werden zusammengefasst (z. B. Handy + Festnetz); gleiche Nummern in verschiedenen Schreibweisen (`+49 151 …`, `0151…`) werden erkannt |

Unbekannte Nummern lassen sich vor dem Start umbenennen oder ausblenden (z. B. die Mailbox). Diese Anpassungen bleiben nur auf deinem Gerät.

## Entwicklung

Voraussetzung: Node.js 22+

```bash
npm install
```

```bash
npm run dev
```

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver mit Hot Reload |
| `npm run build` | Produktions-Build nach `dist/` |
| `npm run build:single` | Alles in **eine** HTML-Datei (`dist-single/index.html`), z. B. zum Weitergeben |
| `npm test` | Unit-Tests (Parser, Statistik, Formatierung) |
| `npm run test:e2e` | Browser-Tests mit Playwright (vorher `npm run build`) |
| `npm run check` | Lint + Typprüfung + Unit-Tests |

### Aufbau

```
src/
  lib/
    parsers/      Import: Android-XML, CSV/JSON, SQLite (iPhone/Android, inkl. WAL), vCard
    stats.ts      Auswertung: Top-Kontakte, Rekorde, Uhrzeiten, Serien …
    personality.ts  „Telefon-Typ“
    slides.ts     Welche Slides es gibt (Reihenfolge, Farben, Motive)
    share/        Teilen-Grafiken (Canvas, 1080×1920 bzw. 1080×1350) und Teilen-Logik
    demo.ts       Erfundene Demo-Daten (deterministisch)
  components/     Startseite, Import, Einstellungen, Story, Slides, Teilen-Menü, Galerie
tests/            Unit-Tests (Vitest) und Browser-Tests (Playwright)
```

Technik: React 19, TypeScript, Vite, Motion (Animationen), sql.js (SQLite im Browser), Canvas-API für die Grafiken, Web Share API zum Teilen.

## Veröffentlichen (GitHub Pages)

Der Workflow `.github/workflows/deploy.yml` baut die App bei jedem Push auf den Standard-Branch und veröffentlicht sie auf GitHub Pages. Einmalig einschalten unter **Settings → Pages → Build and deployment → Source: GitHub Actions**. Danach ist die App unter `https://<benutzer>.github.io/calls-wrapped/` erreichbar – am Handy öffnen und „Zum Home-Bildschirm hinzufügen“.

> Das direkte Teilen von Bildern in Apps funktioniert über die Web Share API (Android/Chrome, iOS/Safari ab iOS 15). Am Computer wird das Bild stattdessen gespeichert bzw. kopiert und die Plattform geöffnet.

## Datenschutz

- Keine Server, kein Tracking, keine externen Schriften oder Skripte zur Laufzeit.
- Importierte Daten werden nur lokal im Browser (IndexedDB) gespeichert, damit du nicht neu importieren musst – mit einem Klick auf „Daten von diesem Gerät löschen“ sind sie weg.
- Geteilte Grafiken enthalten nie Telefonnummern im Klartext.

---

Calls Wrapped steht in keiner Verbindung zu Spotify, Apple, Google oder den genannten Apps. Markennamen und Logos dienen nur zur Kennzeichnung der Teilen-Ziele.
