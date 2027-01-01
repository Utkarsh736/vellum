# Changelog

All notable changes to Vellum. Dates are when the change merged to `main`.

## [Unreleased]

### Desktop quick wins

- PDF reader re-renders fit-width when the window/container is resized
  (debounced `ResizeObserver`), instead of keeping a stale scale.
- PDF cover generation is capped at 2 concurrent renders; further covers
  queue instead of thrashing memory/CPU on large imports.
- Reader components (pdf.js, epub.js) lazy-load on first open — the library
  startup bundle drops from ~870 KB to ~170 KB JS.
- Removed redundant dynamic `import()`s (dialog, event listener, update
  path); cover rendering reuses the shared pdf.js setup including its
  worker configuration.
- Progress saves that fail now surface a toast + "progress not saving"
  hint in the reader bar, retain the payload, and retry on the next save.

## 0.1.0 — 2026-12-22

Initial desktop release candidate (Linux first supported OS):

- PDF & EPUB library with metadata covers, drag-and-drop and picker import.
- Reading progress with resume (PDF page / EPUB CFI), debounced saves.
- Moved-file recovery ("Locate file…") keeping progress and cover.
- Per-file import failure reporting (a bad file no longer aborts a batch).
- CI gates: `cargo fmt`, clippy (`-D warnings`), core + frontend tests,
  native desktop compile, Linux packaging + launch smoke test.
- Offline-first: no telemetry, no network permission, no account.

See [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) for the P0
checklist (security/privacy review still outstanding before public
distribution).
