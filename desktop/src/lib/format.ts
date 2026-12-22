/** Small pure formatting helpers used across the UI. */

export function formatAuthor(author: string | null): string {
  return author?.trim() || "Unknown author";
}

export function formatDate(ms: number): string {
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  });
}

/** 0.0..1.0 → "42%" (never "100%" unless actually finished). */
export function formatPercent(p: number | null): string {
  if (p == null) return "";
  return `${Math.round(p * 100)}%`;
}

/** True when the book was opened but not finished. */
export function isReading(book: { progress_percent: number | null }): boolean {
  const p = book.progress_percent;
  return p != null && p > 0 && p < 0.995;
}

export function isFinished(book: { progress_percent: number | null }): boolean {
  const p = book.progress_percent;
  return p != null && p >= 0.995;
}

export function fileName(path: string): string {
  const clean = path.replace(/[\\/]+$/, "");
  const idx = Math.max(clean.lastIndexOf("/"), clean.lastIndexOf("\\"));
  return idx === -1 ? clean : clean.slice(idx + 1);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000; // avoid arg-count limits
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * Render an unknown thrown value as a readable message. Tauri invoke
 * failures arrive as plain `VellumErrorPayload` objects (`{kind, ...}`),
 * not `Error` instances — `String(e)` on those gives "[object Object]".
 * Mirrors the Rust `Display` impls in core-lib/src/error.rs.
 */
export function formatError(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "object" && e != null) {
    const p = e as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    switch (p.kind) {
      case "io":
        return `Could not read \`${str(p.path)}\`: ${str(p.message) || "unknown error"}`;
      case "database":
        return `Database error: ${str(p.message) || "unknown error"}`;
      case "unsupported_format":
        return `Unsupported book format: \`${str(p.path)}\` (only PDF and EPUB)`;
      case "book_already_exists":
        return `This book is already in the library: \`${str(p.path)}\``;
      case "corrupt_file":
        return `Corrupt or unreadable book file \`${str(p.path)}\`${str(p.message) ? `: ${str(p.message)}` : ""}`;
      case "book_not_found":
        return `No book with id ${String(p.id ?? "?")}`;
      case "invalid_argument":
        return str(p.message) || "Invalid argument";
      default:
        if (str(p.message)) return str(p.message);
        if (typeof p.kind === "string") return `Library error (${p.kind})`;
        return "Unknown error";
    }
  }
  return String(e);
}
