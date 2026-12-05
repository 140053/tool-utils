"use client";

import { useEffect, useRef, useState } from "react";
import { downloadBlob } from "@/lib/download";
import {
  buildOrganizedPdf,
  MAX_FILE_BYTES,
  PdfProblem,
  renderThumbnails,
  type PageItem,
  type Rotation,
  type SourcePage,
} from "@/lib/pdf-organize";

// Keep these two in step with .page-thumb in globals.css.
const BOX_W = 150;
const BOX_H = 200;
const FALLBACK_SIZE = { width: 595, height: 842 };

function turn(rotation: Rotation, delta: 90 | -90): Rotation {
  return ((((rotation + delta) % 360) + 360) % 360) as Rotation;
}

function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Thumb({ page, rotation, blank }: { page: SourcePage | undefined; rotation: Rotation; blank: boolean }) {
  const size = page ?? FALLBACK_SIZE;
  const quarterTurn = rotation === 90 || rotation === 270;
  const shownWidth = quarterTurn ? size.height : size.width;
  const shownHeight = quarterTurn ? size.width : size.height;
  // Fit the rotated page inside the box, then size the unrotated image to match.
  const scale = Math.min(BOX_W / shownWidth, BOX_H / shownHeight);
  const style = {
    width: size.width * scale,
    height: size.height * scale,
    transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
  };

  return (
    <div className="page-thumb">
      {!blank && page?.thumb ? (
        <img src={page.thumb} alt="" draggable={false} style={style} />
      ) : (
        <span className={blank ? "page-sheet" : "page-sheet pending"} style={style} />
      )}
    </div>
  );
}

export default function OrganizePdf() {
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [sources, setSources] = useState<(SourcePage | undefined)[]>([]);
  const [items, setItems] = useState<PageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);

  const bytes = useRef<ArrayBuffer | null>(null);
  const run = useRef(0);
  const counter = useRef(0);
  const newId = () => `page-${++counter.current}`;

  // Stop any thumbnail drawing that is still going when the tab is closed.
  useEffect(
    () => () => {
      run.current++;
    },
    []
  );

  const loadFile = async (picked: File) => {
    const mine = ++run.current;
    const cancelled = () => mine !== run.current;

    setError(null);
    if (picked.type !== "application/pdf" && !/\.pdf$/i.test(picked.name)) {
      setError("Choose a PDF file.");
      return;
    }
    if (picked.size > MAX_FILE_BYTES) {
      setError(`That file is ${formatSize(picked.size)}. The limit is ${formatSize(MAX_FILE_BYTES)}.`);
      return;
    }

    setLoading(true);
    setFile(null);
    setSources([]);
    setItems([]);
    bytes.current = null;

    try {
      const data = await picked.arrayBuffer();
      if (cancelled()) return;
      bytes.current = data;
      await renderThumbnails(
        data,
        {
          onCount: (count) => {
            setFile({ name: picked.name, size: picked.size });
            setSources(new Array<SourcePage | undefined>(count).fill(undefined));
            setItems(Array.from({ length: count }, (_, index) => ({ id: newId(), source: index, rotation: 0 })));
          },
          onPage: (index, page) =>
            setSources((previous) => {
              const next = previous.slice();
              next[index] = page;
              return next;
            }),
        },
        cancelled
      );
    } catch (problem) {
      if (cancelled()) return;
      bytes.current = null;
      setFile(null);
      setSources([]);
      setItems([]);
      setError(problem instanceof PdfProblem ? problem.message : "Something went wrong while opening the PDF.");
    } finally {
      if (!cancelled()) setLoading(false);
    }
  };

  const rotate = (id: string, delta: 90 | -90) =>
    setItems((list) => list.map((item) => (item.id === id ? { ...item, rotation: turn(item.rotation, delta) } : item)));

  const remove = (id: string) => setItems((list) => list.filter((item) => item.id !== id));

  const duplicate = (id: string) => {
    const copyId = newId();
    setItems((list) => {
      const at = list.findIndex((item) => item.id === id);
      if (at < 0) return list;
      return [...list.slice(0, at + 1), { ...list[at], id: copyId }, ...list.slice(at + 1)];
    });
  };

  const move = (id: string, step: -1 | 1) =>
    setItems((list) => {
      const at = list.findIndex((item) => item.id === id);
      const to = at + step;
      if (at < 0 || to < 0 || to >= list.length) return list;
      return moveItem(list, at, to);
    });

  const addBlank = () => {
    const blankId = newId();
    setItems((list) => [...list, { id: blankId, source: null, rotation: 0 }]);
  };

  const reverse = () => setItems((list) => list.slice().reverse());

  const reset = () => setItems(sources.map((_, index) => ({ id: newId(), source: index, rotation: 0 })));

  const dropOn = (targetId: string) => {
    const movedId = dragId;
    setDragId(null);
    setOverId(null);
    if (!movedId || movedId === targetId) return;
    setItems((list) => {
      const from = list.findIndex((item) => item.id === movedId);
      const to = list.findIndex((item) => item.id === targetId);
      return from < 0 || to < 0 ? list : moveItem(list, from, to);
    });
  };

  const download = async () => {
    if (!bytes.current || !file || items.length === 0) return;
    setExporting(true);
    setError(null);
    try {
      const blob = await buildOrganizedPdf(bytes.current, items);
      const base = file.name.replace(/\.pdf$/i, "").replace(/[^\p{L}\p{N} ._-]/gu, "_") || "document";
      downloadBlob(blob, `${base}-organized.pdf`);
    } catch (problem) {
      setError(problem instanceof PdfProblem ? problem.message : "The new PDF could not be created.");
    } finally {
      setExporting(false);
    }
  };

  const hasFile = file !== null;
  const drawn = sources.filter((page) => page?.thumb).length;
  const blankSize = sources[0];
  const changed = hasFile && items.length !== sources.length ? ` (${sources.length} in the original)` : "";

  return (
    <section className="panel organize">
      <h2>Organize PDF</h2>
      <p className="muted lead">
        Reorder, rotate, delete or add pages, then download the new PDF. The file stays in your browser.
      </p>

      {!hasFile && (
        <label
          className={`dropzone${dropActive ? " active" : ""}`}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            setDropActive(true);
          }}
          onDragLeave={() => setDropActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDropActive(false);
            const dropped = event.dataTransfer.files[0];
            if (dropped) void loadFile(dropped);
          }}
        >
          <input
            className="visually-hidden"
            type="file"
            accept="application/pdf,.pdf"
            disabled={loading}
            onChange={(event) => {
              const picked = event.target.files?.[0];
              event.target.value = "";
              if (picked) void loadFile(picked);
            }}
          />
          <strong>{loading ? "Opening PDF…" : "Select a PDF file"}</strong>
          <span className="muted">or drop it here · up to {formatSize(MAX_FILE_BYTES)}</span>
        </label>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {hasFile && (
        <>
          <div className="organize-bar">
            <p className="organize-file">
              <strong>{file.name}</strong>
              <span className="muted">
                {" "}
                · {formatSize(file.size)} · {items.length} {items.length === 1 ? "page" : "pages"}
                {changed}
              </span>
            </p>
            <div className="actions">
              <button className="ghost" onClick={addBlank}>
                Add blank page
              </button>
              <button className="ghost" onClick={reverse} disabled={items.length < 2}>
                Reverse order
              </button>
              <button className="ghost" onClick={reset}>
                Reset
              </button>
              <label className="ghost-file">
                Choose another file
                <input
                  className="visually-hidden"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(event) => {
                    const picked = event.target.files?.[0];
                    event.target.value = "";
                    if (picked) void loadFile(picked);
                  }}
                />
              </label>
              <button onClick={download} disabled={exporting || loading || items.length === 0}>
                {exporting ? "Creating PDF…" : "Download PDF"}
              </button>
            </div>
          </div>

          <p className="muted status" role="status">
            {loading
              ? `Preparing thumbnails… ${drawn} of ${sources.length}`
              : items.length === 0
                ? "Every page was removed. Reset to bring them back, or add a blank page."
                : "Drag pages to reorder them, or use the arrow buttons."}
          </p>

          <ol className="page-grid" aria-label="Pages in the new PDF">
            {items.map((item, index) => {
              const blank = item.source === null;
              const page = blank ? blankSize : sources[item.source as number];
              return (
                <li
                  key={item.id}
                  className={`page-card${dragId === item.id ? " dragging" : ""}${overId === item.id && dragId !== item.id ? " over" : ""}`}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", item.id);
                    setDragId(item.id);
                  }}
                  onDragOver={(event) => {
                    if (!dragId) return;
                    event.preventDefault();
                    setOverId(item.id);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    dropOn(item.id);
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setOverId(null);
                  }}
                >
                  <button
                    className="icon-btn remove"
                    onClick={() => remove(item.id)}
                    aria-label={`Delete page ${index + 1}`}
                    title="Delete page"
                  >
                    ✕
                  </button>
                  <Thumb page={page} rotation={item.rotation} blank={blank} />
                  <p className="page-label">
                    <strong>{index + 1}</strong>
                    <span className="muted">{blank ? "Blank page" : `Original page ${(item.source as number) + 1}`}</span>
                  </p>
                  <div className="page-tools">
                    <button
                      className="icon-btn"
                      onClick={() => move(item.id, -1)}
                      disabled={index === 0}
                      aria-label={`Move page ${index + 1} earlier`}
                      title="Move earlier"
                    >
                      ◀
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() => rotate(item.id, -90)}
                      aria-label={`Rotate page ${index + 1} left`}
                      title="Rotate left"
                    >
                      ↺
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() => rotate(item.id, 90)}
                      aria-label={`Rotate page ${index + 1} right`}
                      title="Rotate right"
                    >
                      ↻
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() => duplicate(item.id)}
                      aria-label={`Duplicate page ${index + 1}`}
                      title="Duplicate page"
                    >
                      ⧉
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() => move(item.id, 1)}
                      disabled={index === items.length - 1}
                      aria-label={`Move page ${index + 1} later`}
                      title="Move later"
                    >
                      ▶
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
