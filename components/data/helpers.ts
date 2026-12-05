// Small pure helpers shared by the Data analysis tabs. No React here.
import { completeRows, getCol, numMatrix, type Dataset } from "@/lib/data-core";
import type { GroupData } from "@/lib/data-tests";

const collate = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** The value if it is one of the names, otherwise the name at the fallback position (or "" when there are none). */
export function pickValid(value: string, names: string[], fallback = 0): string {
  if (names.includes(value)) return value;
  return names[Math.min(fallback, names.length - 1)] ?? "";
}

/** A multi-selection restricted to names that still exist. `null` means "not touched yet", so the default applies. */
export function keepValid(selected: string[] | null, names: string[], defaults: string[]): string[] {
  return (selected ?? defaults).filter((n) => names.includes(n));
}

export interface LevelCol { name: string; levels: string[] }

/**
 * Columns with between `min` and `max` distinct values, with their sorted levels. Counting stops as soon as a
 * column passes `max`, so a column of unique IDs or a continuous measurement costs almost nothing.
 */
export function levelCols(ds: Dataset, min: number, max: number, kind: "text" | "any" = "text"): LevelCol[] {
  const out: LevelCol[] = [];
  for (const c of ds.columns) {
    if (kind === "text" && c.type !== "text") continue;
    const seen = new Set<string>();
    let over = false;
    for (const v of c.values) {
      if (v === null) continue;
      seen.add(String(v));
      if (seen.size > max) { over = true; break; }
    }
    if (over || seen.size < min) continue;
    out.push({ name: c.name, levels: [...seen].sort(collate) });
  }
  return out;
}

/** Split a numeric column into groups by the values of another column. Rows missing either value are skipped. */
export function splitByGroup(ds: Dataset, valueCol: string, groupCol: string, only?: string[]): GroupData[] {
  const v = getCol(ds, valueCol)?.values ?? [];
  const g = getCol(ds, groupCol)?.values ?? [];
  const map = new Map<string, number[]>();
  for (let i = 0; i < ds.rows; i++) {
    const x = v[i], k = g[i];
    if (typeof x !== "number" || k === null) continue;
    const key = String(k);
    if (only && !only.includes(key)) continue;
    let a = map.get(key);
    if (!a) map.set(key, (a = []));
    a.push(x);
  }
  const keys = (only ?? [...map.keys()].sort(collate)).filter((k) => map.has(k));
  return keys.map((label) => ({ label, values: map.get(label)! }));
}

/** Two numeric columns reduced to the rows where both have a value. */
export function pairVectors(ds: Dataset, a: string, b: string): { x: number[]; y: number[]; dropped: number } {
  const idx = completeRows(ds, [a, b]);
  const [x, y] = numMatrix(ds, [a, b], idx);
  return { x, y, dropped: ds.rows - idx.length };
}

/** Two columns of any type as text, reduced to the rows where both have a value. */
export function pairStrings(ds: Dataset, a: string, b: string): { x: string[]; y: string[]; dropped: number } {
  const idx = completeRows(ds, [a, b]);
  const ca = getCol(ds, a)!.values, cb = getCol(ds, b)!.values;
  return { x: idx.map((i) => String(ca[i])), y: idx.map((i) => String(cb[i])), dropped: ds.rows - idx.length };
}

/** The dataset as an array of plain records, for JSON export. */
export function toRecords(ds: Dataset): Record<string, number | string | null>[] {
  const out: Record<string, number | string | null>[] = new Array(ds.rows);
  for (let i = 0; i < ds.rows; i++) {
    const r: Record<string, number | string | null> = {};
    for (const c of ds.columns) r[c.name] = c.values[i];
    out[i] = r;
  }
  return out;
}

export const safeFileStem = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "_").slice(0, 60) || "data";

/** Let the browser paint a "working" message before a long synchronous calculation starts. */
export const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
