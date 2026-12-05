"use client";

// Shared building blocks for the Data analysis tabs.
import { useCallback, useId, useMemo, useState, type ReactNode } from "react";
import { fmtCell, type Column, type Dataset } from "@/lib/data-core";
import { downloadBlob, downloadText, svgToPngBlob } from "@/lib/download";
import { nextPaint } from "./helpers";

export type ColKind = "number" | "text" | "any";

export const colNames = (ds: Dataset, kind: ColKind): string[] =>
  (kind === "any" ? ds.columns : ds.columns.filter((c: Column) => c.type === kind)).map((c) => c.name);

/* ------------------------------------------------------------------ Controls */

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label>
      {label}
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** A drop-down of column names. The parent keeps `value` valid (see pickValid). */
export function NameSelect({
  label, names, value, onChange, hint, none,
}: { label: string; names: string[]; value: string; onChange: (v: string) => void; hint?: string; none?: string }) {
  return (
    <Field label={label} hint={hint}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {none !== undefined && <option value="">{none}</option>}
        {names.map((n) => <option key={n} value={n}>{n}</option>)}
        {names.length === 0 && none === undefined && <option value="">(none available)</option>}
      </select>
    </Field>
  );
}

/** A scrollable checklist of names with All / None shortcuts. Selection keeps the dataset's column order. */
export function CheckList({
  label, names, selected, onChange, hint,
}: { label: string; names: string[]; selected: string[]; onChange: (v: string[]) => void; hint?: string }) {
  const toggle = (n: string, on: boolean) => onChange(names.filter((x) => (x === n ? on : selected.includes(x))));
  return (
    <fieldset className="checklist">
      <legend>{label}</legend>
      <div className="checklist-tools">
        <button type="button" className="linkbtn" onClick={() => onChange(names)}>All</button>
        <button type="button" className="linkbtn" onClick={() => onChange([])}>None</button>
        <span className="muted">{selected.length} of {names.length} selected</span>
      </div>
      <div className="checklist-box">
        {names.map((n) => (
          <label key={n} className="check">
            <input type="checkbox" checked={selected.includes(n)} onChange={(e) => toggle(n, e.target.checked)} />
            {n}
          </label>
        ))}
        {names.length === 0 && <span className="muted">No suitable columns.</span>}
      </div>
      {hint && <small>{hint}</small>}
    </fieldset>
  );
}

export function NumberField({
  label, value, onChange, min, max, step, hint,
}: { label: string; value: number | string; onChange: (v: string) => void; min?: number; max?: number; step?: number | string; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <input type="number" inputMode="decimal" value={value} min={min} max={max} step={step} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="check cstack">
      <span className="crow">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** Heading plus a block of controls. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2>{title}</h2>
      {children}
    </>
  );
}

/* -------------------------------------------------------------------- Status */

export function Notice({ kind = "info", children }: { kind?: "info" | "ok" | "warn" | "error"; children: ReactNode }) {
  return (
    <p className={`notice ${kind}`} role={kind === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}

/** Busy message and error message for one tab. */
export function ActionStatus({ busy, error }: { busy: string | null; error: string }) {
  return (
    <>
      <p className="busy" role="status" aria-live="polite">{busy ? `${busy}` : ""}</p>
      {error && <Notice kind="error">{error}</Notice>}
    </>
  );
}

/**
 * Runs a calculation after letting the browser paint a "working" message. The function may return a string, which
 * is shown as an error message (the library functions report problems that way), or throw.
 */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const run = useCallback(async function <T>(label: string, fn: () => T | string): Promise<T | undefined> {
    setError("");
    setBusy(label);
    await nextPaint();
    try {
      const r = fn();
      if (typeof r === "string") {
        setError(r);
        return undefined;
      }
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong while calculating.");
      return undefined;
    } finally {
      setBusy(null);
    }
  }, []);
  return { busy, error, setError, run };
}

/* -------------------------------------------------------------------- Tables */

export function KV({ rows }: { rows: [string, string][] }) {
  return (
    <div className="scroll-x">
      <table className="rt kv">
        <tbody>
          {rows.map(([k, v], i) => (
            <tr key={i}>
              <th scope="row">{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Table({ head, rows, caption }: { head: string[]; rows: ReactNode[][]; caption: string }) {
  return (
    <div className="scroll-x">
      <table className="rt">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The first rows of the dataset. */
export function DataPreview({ ds, rows = 20, maxCols = 40 }: { ds: Dataset; rows?: number; maxCols?: number }) {
  const n = Math.min(rows, ds.rows);
  const cols = ds.columns.slice(0, maxCols);
  return (
    <div className="scroll-x">
      <table className="rt data">
        <caption className="visually-hidden">First rows of the dataset</caption>
        <thead>
          <tr>
            <th scope="col">Row</th>
            {cols.map((c) => (
              <th key={c.name} scope="col">
                {c.name}
                <span className="coltype">{c.type === "number" ? "num" : "text"}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: n }, (_, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              {cols.map((c) => (
                <td key={c.name} className={c.type === "text" ? "txt" : undefined}>{fmtCell(c.values[i])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">
        Showing the first {n.toLocaleString("en-US")} of {ds.rows.toLocaleString("en-US")} rows
        {ds.columns.length > maxCols ? ` and the first ${maxCols} of ${ds.columns.length} columns` : ""}.
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------- Charts */

/** An SVG chart with PNG and SVG download buttons. `alt` should say what the chart shows. */
export function Chart({ svg, alt, name }: { svg: string; alt: string; name: string }) {
  const src = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, [svg]);
  const [err, setErr] = useState("");
  const id = useId();
  const png = async () => {
    setErr("");
    try {
      downloadBlob(await svgToPngBlob(svg, 2), `${name}.png`);
    } catch {
      setErr("The PNG could not be made in this browser. Download the SVG instead.");
    }
  };
  return (
    <figure className="chart" aria-describedby={err ? id : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} />
      <div className="actions">
        <button className="ghost" onClick={png}>Download PNG</button>
        <button className="ghost" onClick={() => downloadText(svg, `${name}.svg`)}>Download SVG</button>
      </div>
      {err && <p id={id} className="error small">{err}</p>}
    </figure>
  );
}

export function Placeholder({ children }: { children: ReactNode }) {
  return <p className="muted placeholder">{children}</p>;
}
