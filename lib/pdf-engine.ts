"use client";

// The converter's PDF engine: pdf.js, loaded once per page. The worker is
// bundled by the build (new Worker + import.meta.url, served same-origin from
// _next/static); if that construction is unavailable, the worker module is
// imported on the main thread instead — pdf.js picks it up from
// globalThis.pdfjsWorker — so parsing never depends on an external host.
type PdfJs = typeof import("pdfjs-dist");

let engine: Promise<PdfJs> | null = null;

export function loadPdfEngine(): Promise<PdfJs> {
  if (!engine) {
    engine = (async () => {
      const pdfjs = await import("pdfjs-dist");
      try {
        const worker = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
          type: "module",
        });
        pdfjs.GlobalWorkerOptions.workerPort = worker;
      } catch {
        const workerModule = await import("pdfjs-dist/build/pdf.worker.min.mjs");
        (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = workerModule;
        pdfjs.GlobalWorkerOptions.workerPort = null;
      }
      return pdfjs;
    })().catch((error: unknown) => {
      engine = null;
      throw error;
    });
  }
  return engine;
}
