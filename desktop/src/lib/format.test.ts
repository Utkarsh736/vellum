import { describe, expect, it } from "vitest";

import {
  cx,
  fileName,
  formatAuthor,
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

describe("cx", () => {
  it("joins truthy parts with spaces", () => {
    expect(cx("a", false, null, "b", undefined)).toBe("a b");
  });
});
