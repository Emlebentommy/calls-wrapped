# 📞 Calls Wrapped

**Dein Jahr am Telefon – als animierte Story zum Teilen.**
Wie ein Jahresrückblick für Musik, nur für deine Anrufe: Mit wem hast du am häufigsten telefoniert? Mit wem am längsten? Was war dein Rekord-Gespräch? Und welcher Telefon-Typ bist du?

- 🎬 **Animierte Story** im Vollbild – tippen zum Blättern, gedrückt halten zum Pausieren
- 🔊 **Soundeffekte** passend zu jeder Animation (Rattern beim Hochzählen, Trommelwirbel, Konfetti …) – live erzeugt mit der Web Audio API, ohne Audiodateien; abschaltbar über das Lautsprecher-Symbol
- 📊 **14 Highlights**: Minuten, Gespräche, deine Nr. 1, Top 5, meiste Gesprächszeit, längstes Gespräch, Uhrzeiten, Rekordmonat & -tag, längste Serie, verpasste Anrufe, Telefon-Typ und eine Zusammenfassung
- 📲 **Direkt teilen**: Jede Slide als Grafik für Instagram-/WhatsApp-Story (9:16) oder als Post (4:5) – über das Teilen-Menü des Handys in Instagram, WhatsApp, TikTok, Snapchat, Facebook, X, Telegram …
- 🙈 **„Namen kürzen“**: Auf geteilten Grafiken auf Wunsch nur Initialen; Telefonnummern werden immer maskiert
- 🔒 **100 % privat**: Die Auswertung läuft komplett im Browser. Es gibt keinen Server, nichts wird hochgeladen
- 🤖 **Android-App**: liest den Anrufverlauf direkt (nach Freigabe) – nur die Anrufe eines Jahres
- 📱 **Web-App** zusätzlich installierbar auf dem Homescreen (PWA), funktioniert auch offline

## Android-App

Die Android-App liest den Anrufverlauf **direkt** – ohne Export und ohne andere Apps:

1. App öffnen → kurze Erklärung, welche Daten gelesen werden → **„Anrufverlauf freigeben“**.
2. Android fragt nach den Berechtigungen **„Anrufliste“** (`READ_CALL_LOG`, Pflicht) und **„Kontakte“** (`READ_CONTACTS`, freiwillig).
3. Die App liest **nur die Anrufe eines Kalenderjahres** (Standard: laufendes Jahr, im Januar das Vorjahr; umschaltbar auf das Vorjahr) und nur Datum, Dauer, Art, Nummer und den gespeicherten Kontaktnamen. Mit Kontakte-Freigabe gleicht sie **nur diese Nummern** mit den Kontakten ab (eingespeichert?, Name, Profilbild).
4. Schalter **„Nur eingespeicherte Kontakte“** (standardmäßig an): Anrufe von Nummern, die nicht in den Kontakten stehen, zählen nicht mit. Ohne Kontakte-Freigabe gilt als eingespeichert, was im Anrufverlauf einen Kontaktnamen hat.
5. Story ansehen – mit den **Profilbildern** der Kontakte (nur in der App; auf den Teilen-Grafiken bleiben Initialen) und Grafiken **direkt** an Instagram, WhatsApp, TikTok, Snapchat, Facebook, X oder Telegram teilen – oder in der Galerie speichern (Bilder › Calls Wrapped).

Der Anrufverlauf wird nur im Arbeitsspeicher ausgewertet, nicht gespeichert und nicht übertragen. App-Daten sind von Cloud-Backups ausgeschlossen. Die Oberfläche der App darf per Content-Security-Policy keine Verbindungen nach außen aufbauen.

**Technik:** Capacitor 8 (echte Android-App, APK/AAB) mit eigenem nativen Plugin (`android/app/src/main/java/de/callswrapped/app/`):
`CallLogReader` (Abfrage nur der benötigten Spalten im Jahreszeitraum), `ContactLookup` (Abgleich einzelner Nummern per `PhoneLookup`, Profilbilder quadratisch auf 256 px verkleinert), `CallsWrappedPlugin` (Berechtigungen, Teilen per Intent/FileProvider, MediaStore), Tests mit Robolectric.

### App bauen

Voraussetzungen: Node.js 22+, JDK 21, Android SDK (Platform 36).

```bash
npm run android:build
```

Das erzeugt `android/app/build/outputs/apk/debug/app-debug.apk` zum direkten Installieren. Weitere Befehle: `npm run android:sync` (Oberfläche bauen und ins Android-Projekt kopieren), `npm run android:test` (native Tests), danach `npx cap open android` für Android Studio.

Ohne lokale Einrichtung: Der Workflow **Android** (`.github/workflows/android.yml`) baut bei jedem Push eine Debug-APK – unter *Actions → Android → Artifacts → calls-wrapped-debug-apk* herunterladen, aufs Handy kopieren und installieren (Installation aus unbekannten Quellen erlauben).

### Testversion zum Download

Unter einer nicht verlinkten Adresse (`website/public/download-bmez3k7s/`, per `X-Robots-Tag` und `robots`-Meta von Suchmaschinen ausgeschlossen) liegt die aktuelle APK zum direkten Installieren. Für eine neue Version: APK bauen, als `calls-wrapped-<version>.apk` in diesen Ordner legen, alte Datei entfernen und in `index.html` dort Link, Version, Größe und SHA-256 (`sha256sum`) anpassen. Damit Updates ohne Deinstallieren klappen, jede Version mit demselben Schlüssel signieren.

### Für Google Play

1. Upload-Schlüssel erzeugen (einmalig, gut aufbewahren):
   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
   ```
2. Entweder lokal `android/keystore.properties` anlegen (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`; wird nicht committet) und `cd android && ./gradlew bundleRelease` ausführen – oder die Repository-Secrets `CW_KEYSTORE_BASE64` (Inhalt von `base64 -w0 upload.jks`), `CW_KEYSTORE_PASSWORD`, `CW_KEY_ALIAS` und `CW_KEY_PASSWORD` setzen; dann liefert der Workflow zusätzlich ein signiertes `app-release.aab`.
3. **Wichtig:** `READ_CALL_LOG` gehört bei Google Play zu den eingeschränkten Berechtigungen. Für die Veröffentlichung muss in der Play Console die *Berechtigungserklärung* ausgefüllt werden, und Google lässt die Berechtigung nur für bestimmte Kernfunktionen zu. Eine reine Statistik-App ist dort nicht ausdrücklich vorgesehen – eine Ablehnung ist möglich. Die Datenschutzerklärung (calls-wrapped.de/datenschutz) und die Erklärung in der App vor der Abfrage sind dafür bereits vorbereitet.

> iPhone: Apple erlaubt Apps keinen Zugriff auf die Anrufliste. Eine iOS-Version kann deshalb nur mit dem Import-Weg der Web-App arbeiten.

## So kommst du an deine Anrufliste (Web-App)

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
| `npm run build:native` | Oberfläche der Android-App (`dist-native/`) |
| `npm run android:build` | Android-App bauen (Debug-APK) |
| `npm test` | Unit-Tests (Parser, Statistik, Formatierung) |
| `npm run test:e2e` | Browser-Tests mit Playwright für Web-App und App-Oberfläche (vorher `npm run build` und `npm run build:native`) |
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
    sound.ts      Soundeffekte (Web Audio API, Kompressor + Hall; Platz für einen späteren Musik-Bus)
    demo.ts       Erfundene Demo-Daten (deterministisch)
  components/     Startseite, Import, Einstellungen, Story, Slides, Teilen-Menü, Galerie
tests/            Unit-Tests (Vitest) und Browser-Tests (Playwright)
```

Technik: React 19, TypeScript, Vite, Motion (Animationen), Web Audio API (Soundeffekte), sql.js (SQLite im Browser), Canvas-API für die Grafiken, Web Share API zum Teilen.

## Veröffentlichen (GitHub Pages)

Der Workflow `.github/workflows/deploy.yml` baut die App bei jedem Push auf den Standard-Branch und veröffentlicht sie auf GitHub Pages. Einmalig einschalten unter **Settings → Pages → Build and deployment → Source: GitHub Actions**. Danach ist die App unter `https://<benutzer>.github.io/calls-wrapped/` erreichbar – am Handy öffnen und „Zum Home-Bildschirm hinzufügen“.

> Das direkte Teilen von Bildern in Apps funktioniert über die Web Share API (Android/Chrome, iOS/Safari ab iOS 15). Am Computer wird das Bild stattdessen gespeichert bzw. kopiert und die Plattform geöffnet.

## Datenschutz

- Keine Server, kein Tracking, keine externen Schriften oder Skripte zur Laufzeit.
- Importierte Daten werden nur lokal im Browser (IndexedDB) gespeichert, damit du nicht neu importieren musst – mit einem Klick auf „Daten von diesem Gerät löschen“ sind sie weg.
- Geteilte Grafiken enthalten nie Telefonnummern im Klartext.

---

Calls Wrapped steht in keiner Verbindung zu Spotify, Apple, Google oder den genannten Apps. Markennamen und Logos dienen nur zur Kennzeichnung der Teilen-Ziele.
