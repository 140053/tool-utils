// Browser-only helpers for the Organize PDF tool. Nothing here talks to a server:
// pdfjs-dist draws the page thumbnails and pdf-lib builds the reordered file.
// Both libraries are imported on demand so they stay out of the first page load.

export type Rotation = 0 | 90 | 180 | 270;

/** One page in the working list. `source` is the page index in the uploaded file, or null for a blank page. */
export type PageItem = {
  id: string;
  source: number | null;
  /** Extra clockwise rotation the user added on top of the page's own rotation. */
  rotation: Rotation;
};

export type SourcePage = {
  width: number;
  height: number;
  /** JPEG data URL, set once the thumbnail has been drawn. */
  thumb: string | null;
};

export const MAX_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_PAGES = 500;

const THUMB_WIDTH = 300;

export class PdfProblem extends Error {}

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  return pdfjs;
}

type ThumbnailHandlers = {
  onCount: (count: number) => void;
  onPage: (index: number, page: SourcePage) => void;
};

/**
 * Opens the PDF, reports the page count, then draws each page one at a time so large files
 * do not freeze the tab. Stops quietly as soon as `isCancelled()` returns true.
 */
export async function renderThumbnails(data: ArrayBuffer, handlers: ThumbnailHandlers, isCancelled: () => boolean) {
  const pdfjs = await loadPdfjs();
  // pdf.js takes ownership of the buffer it is given, so hand it a copy.
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) });
  let doc;
  try {
    doc = await task.promise;
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "PasswordException") {
      throw new PdfProblem("This PDF is password-protected. Remove the password and try again.");
    }
    if (name === "InvalidPDFException") {
      throw new PdfProblem("This file could not be read as a PDF. It may be damaged.");
    }
    throw new PdfProblem("This PDF could not be opened.");
  }

  try {
    if (doc.numPages > MAX_PAGES) {
      throw new PdfProblem(`This PDF has ${doc.numPages} pages. The limit is ${MAX_PAGES}.`);
    }
    if (isCancelled()) return;
    handlers.onCount(doc.numPages);

    for (let index = 0; index < doc.numPages; index++) {
      if (isCancelled()) return;
      const page = await doc.getPage(index + 1);
      const base = page.getViewport({ scale: 1 });
      handlers.onPage(index, { width: base.width, height: base.height, thumb: null });

      const viewport = page.getViewport({ scale: THUMB_WIDTH / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      let thumb: string | null = null;
      try {
        await page.render({ canvas, viewport }).promise;
        thumb = canvas.toDataURL("image/jpeg", 0.82);
      } catch {
        // A page that cannot be drawn still keeps its place; it just shows an empty thumbnail.
      }
      page.cleanup();
      if (isCancelled()) return;
      handlers.onPage(index, { width: base.width, height: base.height, thumb });
    }
  } finally {
    void task.destroy();
  }
}

/** Builds the new PDF from the original bytes and the user's page list. */
export async function buildOrganizedPdf(data: ArrayBuffer, items: PageItem[]): Promise<Blob> {
  const { PDFDocument, degrees } = await import("pdf-lib");

  let source;
  try {
    source = await PDFDocument.load(data, { updateMetadata: false });
  } catch {
    throw new PdfProblem("The original PDF could not be processed. It may be encrypted or damaged.");
  }

  const output = await PDFDocument.create();
  const blankSize = source.getPageCount() > 0 ? source.getPage(0).getSize() : { width: 595.28, height: 841.89 };

  const wanted = items.flatMap((item) => (item.source === null ? [] : [item.source]));
  const copies = await output.copyPages(source, wanted);

  let next = 0;
  for (const item of items) {
    const page = item.source === null ? output.addPage([blankSize.width, blankSize.height]) : output.addPage(copies[next++]);
    if (item.rotation !== 0) {
      page.setRotation(degrees((page.getRotation().angle + item.rotation) % 360));
    }
  }

  output.setProducer("Tool Utils");
  const bytes = await output.save();
  // Copy into a fresh buffer so the Blob never sits on a shared one.
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}
