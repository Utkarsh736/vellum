# Pre-release (P0) checklist — desktop

Status against the P0 list before sharing an alpha externally.
**First supported OS: Linux** (Ubuntu 24.04+ / Fedora 40+ / Debian 13+ —
the AppImage needs `libwebkit2gtk-4.1` on the host; see
[desktop/README.md](../desktop/README.md)). macOS and Windows packaging are
configured (`app`/`dmg`, `nsis`/`msi`) but **not yet verified** — do not
advertise them until built and launched there. Android is out of scope until
the desktop MVP ships.

## 1. Desktop installer builds and launches (Linux)

- [x] `npm run tauri build` produces `.AppImage` and `.deb` under
      `target/release/bundle/`.
- [x] Launch smoke: the built binary starts and stays running (verified
      locally and in CI under `xvfb`, see step 3).
- [ ] macOS `.app`/`.dmg` and Windows MSI/NSIS: build + launch unverified.

## 2. Import → read → close → restart → resume (PDF and EPUB)

- [x] Core restart test (`restart_resume_pdf_and_epub_progress`): import both
      formats, save progress, drop the library, reopen the same database,
      progress + location intact.
- [x] Rapid page turn → leave reader: readers now flush the debounced
      progress save *before* unmounting (and best-effort on window close),
      so the library refresh can't race the final save.
- [ ] Manual GUI pass still recommended before sharing: import a real large
      PDF/EPUB in the built app, read, quit, relaunch, confirm resume.

## 3. Native desktop compilation in CI

CI (`.github/workflows/ci.yml`) now gates on:

- [x] `cargo fmt --check` and `cargo clippy -- -D warnings` (core + desktop).
- [x] `cargo test -p vellum-core`, frontend build + tests.
- [x] Native desktop compile: `cargo build -p vellum-desktop` (Linux deps).
- [x] Packaging smoke on Linux: `tauri build`, AppImage + `.deb` must exist,
      binary must stay alive under `xvfb-run`.

## 4. Moved-file recovery and import error handling

- [x] Moved file: core keeps id/progress/cover across `update_book_path`
      (`moved_file_recovery_survives_restart`, incl. across a restart);
      the desktop command now refuses to re-point at a missing, corrupt, or
      wrong-format file before updating the row.
- [x] Import errors: one bad file no longer aborts the batch — per-file
      failures are collected and surfaced (`failed` in `AddBooksResult`);
      duplicates still skip; unsupported files dropped by the picker/drag
      filter now show a toast instead of vanishing silently.
- [x] Corrupt PDF/EPUB imports leave no partial library entry
      (`corrupt_pdf_and_epub_imports_leave_no_partial_entry`).
- [x] Removing a library entry never deletes the original book file
      (`remove_book_keeps_original_file_on_disk`).
- [x] Tauri error payloads render as readable messages everywhere
      (`formatError`), not `[object Object]`.

## 5. Security and privacy review

- [ ] **Unassessed.** No independent security/privacy review has been done;
      passing builds and [PRIVACY.md](PRIVACY.md) imply no assurance.
      Arrange one before public distribution. Known review surface:
      `read_book_file` path guard, asset-protocol scope for covers, CSP,
      EPUB script containment (`allowScriptedContent: false`), and the
      `update_book_path` validation added in step 4.
