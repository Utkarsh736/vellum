/**
 * App-wide library state: the book list, mutating operations with refresh,
 * and a small toast queue (aria-live).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { open } from "@tauri-apps/plugin-dialog";
import * as api from "../lib/tauri";
import type { Book } from "../lib/types";
import { bytesToBase64, fileName, formatError } from "../lib/format";

export interface Toast {
  id: number;
  message: string;
  tone: "info" | "success" | "danger";
}

interface LibraryContextValue {
  books: Book[];
  loading: boolean;
  refresh: () => Promise<void>;
  addFromPaths: (paths: string[]) => Promise<void>;
  addFromPicker: () => Promise<void>;
  remove: (book: Book) => Promise<void>;
  onBookChanged: (book: Book) => void;
  toasts: Toast[];
  pushToast: (message: string, tone?: Toast["tone"]) => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

const BOOK_EXTENSIONS = /\.(pdf|epub)$/i;

/**
 * Cap on simultaneous PDF cover renders. Each job reads the whole book file
 * into memory and rasterizes page 1, so importing many PDFs at once should
 * queue instead of thrashing.
 */
const MAX_CONCURRENT_COVERS = 2;

let toastSeq = 1;

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const coverJobs = useRef(new Set<number>()); // book ids queued/running for cover render
  const coverQueue = useRef<Array<() => Promise<void>>>([]);
  const activeCovers = useRef(0);

  const pushToast = useCallback(
    (message: string, tone: Toast["tone"] = "info") => {
      const id = toastSeq++;
      setToasts((t) => [...t.slice(-2), { id, message, tone }]);
      setTimeout(() => {
        setToasts((t) => t.filter((x) => x.id !== id));
      }, 4200);
    },
    [],
  );

  const refresh = useCallback(async () => {
    try {
      setBooks(await api.getLibrary());
    } catch (e) {
      pushToast(formatError(e), "danger");
    }
  }, [pushToast]);

  useEffect(() => {
    void refresh().finally(() => setLoading(false));
  }, [refresh]);

  /** Patch one book in place (progress/cover updated while reading). */
  const onBookChanged = useCallback((book: Book) => {
    setBooks((list) => list.map((b) => (b.id === book.id ? book : b)));
  }, []);

  /**
   * PDFs carry no embedded cover — render page 1 via pdf.js and hand the
   * bytes to the core (privacy: the thumbnail lives in the OS cache dir).
   */
  /** Start queued cover jobs while slots are free. */
  const pumpCoverQueue = useCallback(() => {
    while (
      activeCovers.current < MAX_CONCURRENT_COVERS &&
      coverQueue.current.length > 0
    ) {
      const job = coverQueue.current.shift()!;
      activeCovers.current++;
      void job().finally(() => {
        activeCovers.current--;
        pumpCoverQueue();
      });
    }
  }, []);

  const generatePdfCover = useCallback(
    async (book: Book) => {
      try {
        // Reuse the shared pdf.js setup (worker already configured there)
        // instead of re-importing and re-configuring pdfjs-dist here.
        const { pdfjsLib } = await import("../readers/pdfSetup");

        const data = new Uint8Array(await api.readBookFile(book.file_path));
        const doc = await pdfjsLib.getDocument({
          data,
          // Encrypted PDFs are out of scope — surface as a no-cover, not an error.
          isEvalSupported: false,
        }).promise;
        try {
          const page = await doc.getPage(1);
          const base = page.getViewport({ scale: 1 });
          const scale = Math.min(2, 400 / base.width);
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const ctx = canvas.getContext("2d");
          if (!ctx) return;
          await page.render({ canvasContext: ctx, viewport }).promise;
          const blob = await new Promise<Blob | null>((res) =>
            canvas.toBlob(res, "image/jpeg", 0.82),
          );
          if (!blob) return;
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const updated = await api.setCover(
            book.id,
            bytesToBase64(bytes),
            "jpg",
          );
          onBookChanged(updated);
        } finally {
          await doc.destroy();
        }
      } catch {
        /* cover generation is best-effort */
      }
    },
    [onBookChanged],
  );

  /** Queue a cover job (deduped by book id, capped by MAX_CONCURRENT_COVERS). */
  const renderPdfCover = useCallback(
    (book: Book) => {
      if (coverJobs.current.has(book.id)) return;
      coverJobs.current.add(book.id);
      coverQueue.current.push(async () => {
        try {
          await generatePdfCover(book);
        } finally {
          coverJobs.current.delete(book.id);
        }
      });
      pumpCoverQueue();
    },
    [generatePdfCover, pumpCoverQueue],
  );

  const addFromPaths = useCallback(
    async (paths: string[]) => {
      const bookPaths = paths.filter((p) => BOOK_EXTENSIONS.test(p));
      const unsupported = paths.filter((p) => !BOOK_EXTENSIONS.test(p));
      if (unsupported.length > 0) {
        pushToast(
          `Skipped ${unsupported.length} unsupported file(s) — only PDF and EPUB (${fileName(unsupported[0])})`,
          "danger",
        );
      }
      if (bookPaths.length === 0) return;
      try {
        const result = await api.addBooks(bookPaths);
        if (result.skipped.length > 0) {
          const sample = fileName(result.skipped[0]);
          pushToast(
            `Skipped ${result.skipped.length} already in library (${sample})`,
            "info",
          );
        }
        if (result.failed.length > 0) {
          pushToast(
            `Couldn't add ${result.failed.length} file(s): ${result.failed[0].message}`,
            "danger",
          );
        }
        if (result.added.length > 0) {
          pushToast(`Added ${result.added.length} book(s)`, "success");
        }
        await refresh();
        // Generate missing covers (PDFs) after the grid is visible.
        for (const book of result.added) {
          if (book.format === "pdf" && !book.cover_path) {
            void renderPdfCover(book);
          }
        }
      } catch (e) {
        pushToast(formatError(e), "danger");
      }
    },
    [pushToast, refresh, renderPdfCover],
  );

  const addFromPicker = useCallback(async () => {
    const picked = await open({
      multiple: true,
      title: "Add books to Vellum",
      filters: [
        { name: "Books (PDF, EPUB)", extensions: ["pdf", "epub"] },
      ],
    });
    if (!picked) return;
    const paths = Array.isArray(picked) ? picked : [picked];
    await addFromPaths(paths);
  }, [addFromPaths]);

  const remove = useCallback(
    async (book: Book) => {
      try {
        await api.removeBook(book.id, true);
        setBooks((list) => list.filter((b) => b.id !== book.id));
        pushToast(`Removed “${book.title}” from library`, "info");
      } catch (e) {
        pushToast(formatError(e), "danger");
      }
    },
    [pushToast],
  );

  const value = useMemo(
    () => ({
      books,
      loading,
      refresh,
      addFromPaths,
      addFromPicker,
      remove,
      onBookChanged,
      toasts,
      pushToast,
    }),
    [
      books,
      loading,
      refresh,
      addFromPaths,
      addFromPicker,
      remove,
      onBookChanged,
      toasts,
      pushToast,
    ],
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside LibraryProvider");
  return ctx;
}

