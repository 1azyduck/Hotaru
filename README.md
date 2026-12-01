# Hotaru (蛍)

A browser extension that lights up Japanese text on any web page according to what you already know, like small fireflies in the text. It works with Anki via [AnkiConnect](https://ankiweb.net/shared/info/2055492159).

> **Status:** early development. Done: project skeleton, Anki sync (setup page, local word store, popup sync status). Next: highlighting.

Planned for v1:

- Highlighting based on your study progress (learning, not yet studied, unknown), with words you know well left as plain text.
- A hover card showing reading, meaning, interval and next review, plus an "I know this" button.
- A per-page comprehension score (for example "62% solid · 78% familiar").
- Works offline from a local snapshot, synced automatically when Anki is open.

Everything runs locally. No data leaves your device.

## Development

Requirements: Node.js 24+, Firefox (Chrome is also supported).

```sh
npm install         # install dependencies (also generates .wxt/ types)
npm run dev         # launch Firefox with the extension loaded and live reload
npm run dev:chrome  # same, in Chrome
npm run build       # production build in .output/firefox-mv3/
npm run zip         # zip for store submission
```

Quality checks (also run by CI on every push):

```sh
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm run format      # Prettier (format:check to verify only)
npm test            # Vitest unit tests
npm run check       # all of the above
```

### Loading a build by hand in Firefox

1. `npm run build`
2. Open `about:debugging#/runtime/this-firefox`
3. Click **Load Temporary Add-on…** and select `.output/firefox-mv3/manifest.json`

## Project layout

```
src/
  entrypoints/   WXT entry points: background, content script, popup (options later)
  sources/       data source interface + AnkiConnect implementation   (step 2)
  store/         knowledge store in IndexedDB, with schema migrations  (step 2)
  sync/          polling sync engine and outbox                         (step 2)
  nlp/           tokenizer/analyzer and script helpers
  content/       page scanning, highlighting, hover card               (steps 3–5)
  ui/            shared UI for popup, options, first-run setup
```

Static files copied as-is (icons, `_locales/`) live in `public/` at the repo root.

## License

[MIT](LICENSE)
