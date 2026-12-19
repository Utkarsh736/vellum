import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/tauri", () => ({
  updateProgress: vi.fn(() => Promise.resolve()),
}));

import { updateProgress } from "../lib/tauri";
import {
  decodeLocation,
  encodeLocation,
  ProgressSaver,
  SAVE_DEBOUNCE_MS,
} from "./progress";

const updateProgressMock = vi.mocked(updateProgress);

describe("location locators", () => {
  it("round-trips PDF and EPUB locators", () => {
    const pdf = { type: "pdf", page: 12, total: 240 } as const;
    const epub = { type: "epub", cfi: "epubcfi(/6/14!/4/2/1:0)" } as const;
    expect(decodeLocation(encodeLocation(pdf))).toEqual(pdf);
    expect(decodeLocation(encodeLocation(epub))).toEqual(epub);
  });

  it("returns null for missing, corrupt or legacy locators", () => {
    expect(decodeLocation(null)).toBeNull();
    expect(decodeLocation(undefined)).toBeNull();
    expect(decodeLocation("")).toBeNull();
    expect(decodeLocation("not json")).toBeNull();
    expect(decodeLocation('{"type":"pdf"}')).toBeNull();
    expect(decodeLocation('{"type":"epub"}')).toBeNull();
  });
});

describe("ProgressSaver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    updateProgressMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces rapid saves into a single write with the latest values", async () => {
    const saver = new ProgressSaver(1);
    saver.save(0.1, "pdf:page=1");
    saver.save(0.2, "pdf:page=2");
    saver.save(0.3, "pdf:page=3");

    expect(updateProgressMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(SAVE_DEBOUNCE_MS);

    expect(updateProgressMock).toHaveBeenCalledTimes(1);
    expect(updateProgressMock).toHaveBeenCalledWith(1, "pdf:page=3", 0.3);
  });

  it("flush writes the pending value immediately", async () => {
    const saver = new ProgressSaver(7);
    saver.save(0.5, "epub:cfi=/6/4");
    expect(saver.pending).toBe(true);

    await saver.flush();

    expect(updateProgressMock).toHaveBeenCalledTimes(1);
    expect(updateProgressMock).toHaveBeenCalledWith(7, "epub:cfi=/6/4", 0.5);
    expect(saver.pending).toBe(false);
  });

  it("flush with nothing pending is a no-op", async () => {
    const saver = new ProgressSaver(1);
    await saver.flush();
    expect(updateProgressMock).not.toHaveBeenCalled();
  });

  it("close flushes once and ignores later saves", async () => {
    const saver = new ProgressSaver(3);
    saver.save(0.9, "pdf:page=9");
    await saver.close();

    expect(updateProgressMock).toHaveBeenCalledTimes(1);

    saver.save(1, "pdf:page=10");
    await vi.advanceTimersByTimeAsync(SAVE_DEBOUNCE_MS * 2);
    expect(updateProgressMock).toHaveBeenCalledTimes(1);
  });

  it("swallows write failures so reading can continue", async () => {
    updateProgressMock.mockRejectedValueOnce(new Error("ipc down"));
    const saver = new ProgressSaver(1);
    saver.save(0.1, "pdf:page=1");

    await expect(saver.flush()).resolves.toBeUndefined();
  });
});
