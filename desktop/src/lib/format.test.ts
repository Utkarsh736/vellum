import { describe, expect, it } from "vitest";

import {
  cx,
  fileName,
  formatAuthor,
  formatError,
  formatPercent,
  isFinished,
  isReading,
} from "./format";

describe("formatAuthor", () => {
  it("falls back for null, empty and whitespace-only authors", () => {
    expect(formatAuthor(null)).toBe("Unknown author");
    expect(formatAuthor("")).toBe("Unknown author");
    expect(formatAuthor("   ")).toBe("Unknown author");
  });

  it("trims a real author", () => {
    expect(formatAuthor("  Octavia Butler ")).toBe("Octavia Butler");
  });
});

describe("formatPercent", () => {
  it("renders an empty string when no progress exists", () => {
    expect(formatPercent(null)).toBe("");
  });

  it("rounds to a whole percent", () => {
    expect(formatPercent(0.424)).toBe("42%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(1)).toBe("100%");
  });
});

describe("reading state helpers", () => {
  it("treats untouched books as neither reading nor finished", () => {
    const book = { progress_percent: null };
    expect(isReading(book)).toBe(false);
    expect(isFinished(book)).toBe(false);
  });

  it("treats partial progress as reading", () => {
    const book = { progress_percent: 0.4 };
    expect(isReading(book)).toBe(true);
    expect(isFinished(book)).toBe(false);
  });

  it("treats near-complete progress as finished", () => {
    expect(isFinished({ progress_percent: 0.995 })).toBe(true);
    expect(isFinished({ progress_percent: 1 })).toBe(true);
    expect(isReading({ progress_percent: 1 })).toBe(false);
  });

  it("does not call a zero-progress book as reading", () => {
    expect(isReading({ progress_percent: 0 })).toBe(false);
  });
});

describe("fileName", () => {
  it("extracts names from POSIX paths", () => {
    expect(fileName("/home/me/Books/c.pdf")).toBe("c.pdf");
  });

  it("extracts names from Windows paths", () => {
    expect(fileName("C:\\Books\\d.epub")).toBe("d.epub");
  });

  it("returns bare names unchanged", () => {
    expect(fileName("noext")).toBe("noext");
  });
});

describe("formatError", () => {
  it("renders Error instances by message", () => {
    expect(formatError(new Error("boom"))).toBe("boom");
  });

  it("renders Tauri VellumError payloads instead of [object Object]", () => {
    expect(
      formatError({ kind: "io", path: "/books/x.epub", message: "no such file" }),
    ).toBe("Could not read `/books/x.epub`: no such file");
    expect(formatError({ kind: "unsupported_format", path: "/books/x.mobi" })).toContain(
      "Unsupported book format",
    );
    expect(formatError({ kind: "book_already_exists", path: "/books/x.pdf" })).toContain(
      "already in the library",
    );
    expect(
      formatError({ kind: "corrupt_file", path: "/books/x.pdf", message: "bad xref" }),
    ).toBe("Corrupt or unreadable book file `/books/x.pdf`: bad xref");
    expect(formatError({ kind: "invalid_argument", message: "nope" })).toBe("nope");
    expect(formatError({ kind: "book_not_found", id: 7 })).toBe("No book with id 7");
  });

  it("falls back gracefully for anything else", () => {
    expect(formatError("plain string")).toBe("plain string");
    expect(formatError({ kind: "mystery" })).toBe("Library error (mystery)");
    expect(formatError({ message: "custom" })).toBe("custom");
  });
});

describe("cx", () => {
  it("joins truthy parts with spaces", () => {
    expect(cx("a", false, null, "b", undefined)).toBe("a b");
  });
});
