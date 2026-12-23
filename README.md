# Fretboard Coach

https://t-raidlova.github.io/fretboard-coach/

Learn every note on your bass (4 or 5 strings) or guitar, one string at a time, at your own pace. Tap (or click) the fret on screen, or play the note on your instrument and the app listens.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # learning rules, copy, storage, pitch detection, the main path through a lesson
npm run lint
npm run build      # static site in dist/, works from any path (GitHub Pages, custom domain)
```

## How it is built

- Vite, React, TypeScript (strict), plain CSS with design tokens as variables. No UI or state libraries.
- `src/theory.ts`, `src/lessons.ts`: notes and the lesson path, built from the instrument's tuning (another instrument needs only its tuning in `INSTRUMENTS`).
- `src/progress.ts`, `src/session.ts`: the learning rules as pure functions (a note is known after two right first tries in a row; every unknown note is asked once per session; mixed-up notes come back; 10 prompts a session).
- `src/copy.ts`: every sentence the practice screen says.
- `src/audio/`: microphone input and YIN pitch detection.
- `src/ui/`: screens (Home, Practice, Setup, LessonEnd) and the Fretboard.

## Security and privacy

- Nothing leaves the device: no backend, no accounts, no analytics, no external requests. Fonts are bundled.
- The built page carries a strict Content Security Policy (`vite.config.ts`): scripts, styles and fonts only from the app's own origin, no inline scripts, no objects, no forms.
- The microphone starts only after the player sets it up and only from a click; the signal is analysed in memory, never recorded, played back or sent. It is released when a lesson ends.
- Saved progress lives in `localStorage` and is validated field by field when read (`src/storage.ts`); anything unexpected is dropped.
- No `innerHTML`, no `eval`. Dependencies are pinned to exact versions and install scripts are disabled (`.npmrc`).

## Credits

Fonts, bundled through [Fontsource](https://fontsource.org), all under the [SIL Open Font License 1.1](https://openfontlicense.org):

- [IBM Plex Sans and IBM Plex Mono](https://github.com/IBM/plex), © IBM Corp.
- [Noto Music](https://github.com/notofonts/music), © The Noto Project Authors (used only for ♯ and ♭)
