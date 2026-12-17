# Calls Wrapped

**Your year on the phone, told as an animated story you can share.**

Like a yearly music recap, but for your calls: who did you call most, who did you talk to longest, what was your record call, and what type of caller are you? Everything is analysed on your own device.

Website and demo: [calls-wrapped.de](https://calls-wrapped.de). The app and the website are in German.

<p align="center">
  <img src="website/public/assets/img/screen-minutes.webp" width="19%" alt="Story slide: total minutes on the phone">
  <img src="website/public/assets/img/screen-topContact.webp" width="19%" alt="Story slide: the contact called most often">
  <img src="website/public/assets/img/screen-longestCall.webp" width="19%" alt="Story slide: the longest call">
  <img src="website/public/assets/img/screen-clock.webp" width="19%" alt="Story slide: favourite time of day for calls">
  <img src="website/public/assets/img/screen-personality.webp" width="19%" alt="Story slide: caller type">
</p>

<p align="center"><sub>All names and numbers in the pictures are invented.</sub></p>

## Features

- **Animated story** with 14 slides: minutes, number of calls, top contact, top 5, longest call, time of day, record month, longest streak, missed calls, caller type and a summary. Tap to move on, hold to pause.
- **Sound effects** for each animation. They are generated live and can be muted.
- **Share images** in story format (9:16) or post format (4:5). Names can be shortened to initials, and phone numbers are always masked.
- **Android app** that reads the call history directly, once you allow it.
- **Web app** that imports an exported call list. It can be installed and works offline.

<p align="center">
  <img src="website/public/assets/img/card-summary.webp" width="23%" alt="Share image: yearly summary">
  <img src="website/public/assets/img/card-top5.webp" width="23%" alt="Share image: top five contacts">
  <img src="website/public/assets/img/card-longest.webp" width="23%" alt="Share image: longest call">
  <img src="website/public/assets/img/card-type.webp" width="23%" alt="Share image: caller type">
</p>

## Which version works on my phone?

| | Android | iPhone |
|---|---|---|
| **Android app** | Yes, from Android 7.0 | No |
| **Web app** | Yes, with an exported call list | Yes, with an exported call list |

Apple does not let apps read the call history, so there is no iPhone app.

## What happens to my data?

- The analysis runs on your device. Nothing is uploaded, and there is no tracking.
- The Android app reads the calls of one calendar year and keeps them in memory only. It asks for the call log (required) and contacts (optional, for names and pictures).
- The web app keeps imported data in your browser so you don't have to import it again. One button deletes it.

## Getting your call list into the web app

**Android:** Install *SMS Backup & Restore*, back up only your calls, and pick the resulting `calls-….xml` file. You can select several backups at once; duplicates are merged.

**iPhone**, one of these:

- On a Mac with the same Apple ID, open `~/Library/Application Support/CallHistoryDB/` and select `CallHistory.storedata` together with `CallHistory.storedata-wal`.
- Export the call history as CSV with a backup program such as iMazing.

CSV, JSON and Android's `calllog.db` also work. A `.vcf` contacts file adds names to bare numbers. To try it without your own data, open the demo mode (`#demo`) or import [this sample file](tests/fixtures/calls-beispiel.xml).

## How are calls counted?

| Term | Meaning |
|---|---|
| Call | Answered or connected, longer than 0 seconds |
| Missed | Incoming but not answered, including rejected calls and voicemail |
| Number 1 | The person with the most calls |
| Most time | The person with the longest total talk time |
| Person | Numbers with the same contact name count as one person |

## Run it yourself

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

| Command | Purpose |
|---|---|
| `npm run build` | Build the web app into `dist/` |
| `npm run build:single` | Build everything into one HTML file |
| `npm run android:build` | Build a debug APK (also needs JDK 21 and the Android SDK, platform 36) |
| `npm run check` | Linting, type check and unit tests |
| `npm run test:e2e` | Browser tests (run `build` and `build:native` first) |

The APK ends up in `android/app/build/outputs/apk/debug/`. For a signed release build, put your keystore details in `android/keystore.properties`, which Git ignores, or in the repository secrets listed in [`android.yml`](.github/workflows/android.yml).

<details>
<summary>Project structure</summary>

| Path | Contents |
|---|---|
| `src/lib/parsers/` | Import of XML, CSV, JSON, SQLite and vCard files |
| `src/lib/stats.ts` | Statistics |
| `src/lib/slides.ts` | List of story slides |
| `src/lib/share/` | Share images |
| `src/components/` | User interface |
| `android/` | Android app (Capacitor with a native plugin for the call log) |
| `website/` | The calls-wrapped.de website |
| `tests/` | Unit and browser tests |

</details>

## License

This repository has no license file yet. Until one is added, the code is public to read, but no permission to reuse or redistribute it is granted.

## Credits

Built with [React](https://react.dev), [Vite](https://vite.dev), [Capacitor](https://capacitorjs.com), [Motion](https://motion.dev), [sql.js](https://sql.js.org), [fflate](https://github.com/101arrowz/fflate) and [idb-keyval](https://github.com/jakearchibald/idb-keyval). Confetti by [canvas-confetti](https://github.com/catdad/canvas-confetti), brand icons from [Simple Icons](https://simpleicons.org), fonts [Unbounded](https://fontsource.org/fonts/unbounded) and [Space Grotesk](https://fontsource.org/fonts/space-grotesk) (SIL Open Font License). Each project keeps its own license.

Calls Wrapped is not affiliated with Spotify, Apple, Google or any other company named here. Brand names and logos only identify where an image can be shared.
