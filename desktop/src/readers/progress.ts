/**
 * Vellum reading engine — progress persistence.
 *
 * Contract (shared with the Android reader, see docs/READING_ENGINE.md):
 *  - Readers emit (percent, location) on every *displayed* change.
 *  - Saves are debounced (1200 ms trailing) so page-flipping through a
 *    book writes the SQLite row once, not per page.
 *  - `flush()` forces the pending save (used when a book is closed, the
 *    reader unmounts, or the window is hidden/closed).
 *  - The `location` is a small JSON locator; `percent` is 0.0..=1.0 and is
 *    clamped by the core (readers may emit slight overshoot at a book end).
 */

import { updateProgress } from "../lib/tauri";

export const SAVE_DEBOUNCE_MS = 1200;

/** PDF locator: a page number within a known page count. */
export interface PdfLocation {
  type: "pdf";
  page: number;
  total: number;
}

/** EPUB locator: an EPUB CFI (canonical fragment identifier). */
export interface EpubLocation {
  type: "epub";
  cfi: string;
}

export type ReadingLocation = PdfLocation | EpubLocation;

export function encodeLocation(loc: ReadingLocation): string {
  return JSON.stringify(loc);
}

export function decodeLocation(
  raw: string | null | undefined,
): ReadingLocation | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as ReadingLocation;
    if (obj.type === "pdf" && typeof obj.page === "number") return obj;
    if (obj.type === "epub" && typeof obj.cfi === "string") return obj;
  } catch {
    /* legacy or corrupt locator — start from the beginning */
  }
  return null;
}

/**
 * Debounced, ordered progress writer.
 *
 * Ordering guarantee: if a save is in flight when the next one fires, the
 * newest payload always wins — `latest` holds the most recent value and any
 * in-flight stale write is followed by an immediate re-save.
 */
export interface ProgressSaverCallbacks {
  /** Fired once when entering a failed state (not on every failed retry). */
  onSaveError?: () => void;
  /** Fired once when a save succeeds again after failures. */
  onSaveSuccess?: () => void;
}

export class ProgressSaver {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> = Promise.resolve();
  private latest: { location: string; percent: number } | null = null;
  private closed = false;
  private errorNotified = false;

  constructor(
    private readonly bookId: number,
    private readonly callbacks: ProgressSaverCallbacks = {},
  ) {}

  /** Called by readers on every displayed change. */
  save(percent: number, location: string): void {
    if (this.closed) return;
    this.latest = { location, percent };
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), SAVE_DEBOUNCE_MS);
  }

  /** Write the pending value now (if any). Safe to call repeatedly. */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const payload = this.latest;
    if (!payload) return this.inFlight;
    this.latest = null;
    // Chain writes to keep them ordered. Failures never reject flush()
    // (reading continues), but the payload is retained for the next
    // save/flush to retry, and the UI is told once per failure episode.
    this.inFlight = this.inFlight.then(async () => {
      try {
        await updateProgress(this.bookId, payload.location, payload.percent);
        if (this.errorNotified) {
          this.errorNotified = false;
          this.callbacks.onSaveSuccess?.();
        }
      } catch {
        if (!this.errorNotified) {
          this.errorNotified = true;
          this.callbacks.onSaveError?.();
        }
        // Retain for retry unless a newer save already replaced it.
        if (this.latest == null) this.latest = payload;
      }
    });
    return this.inFlight;
  }

  /** Stop debouncing entirely (reader unmounted). Flushes once. */
  async close(): Promise<void> {
    this.closed = true;
    await this.flush();
  }

  /** True when a save is pending (used by UI to show a "saving" hint). */
  get pending(): boolean {
    return this.timer != null || this.latest != null;
  }
}
