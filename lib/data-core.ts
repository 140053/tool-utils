// Shared types and helpers for the Data analysis tool. Pure TypeScript, no React.

export type ColType = "number" | "text";
/** A cell holds a number, a string, or null for a missing value. */
export type Cell = number | string | null;
export interface Column { name: string; type: ColType; values: Cell[] }
export interface Dataset { name: string; rows: number; columns: Column[] }
/** An operation returns the new dataset and a one-line note for the step log, or an error message. */
export type OpResult = { ds: Dataset; note: string } | string;

export const LIMITS = {
  fileBytes: 50 * 1024 * 1024,
  rows: 500_000,
  cells: 8_000_000,
  /** Rows used by methods that compare rows with each other (k-NN, silhouette). */
  pairwiseRows: 15_000,
  /** Rows used by tree fitting. */
  treeRows: 100_000,
};

/* ------------------------------------------------------------------ Parsing */

const MISSING = new Set(["", "na", "n/a", "nan", "null", "#n/a", "-", "?"]);
const NUM_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

export const isMissingToken = (s: string) => MISSING.has(s.trim().toLowerCase());

/** Strict number: digits, optional sign, decimal point and exponent only. */
export function parseNumber(s: string): number | null {
  const t = s.trim();
  if (!NUM_RE.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/** Forgiving number: strips thousands commas, currency signs, a trailing % and (negative) brackets. */
export function parseLooseNumber(s: string): number | null {
  let t = s.trim().replace(/[\s,$€£₱]/g, "");
  if (t.endsWith("%")) t = t.slice(0, -1);
  if (/^\(.*\)$/.test(t)) t = "-" + t.slice(1, -1);
  return parseNumber(t);
}

/** Build a column from raw strings. It is numeric only when every non-missing value is a number. */
export function buildColumn(name: string, raw: (string | null)[]): Column {
  const n = raw.length;
  const values: Cell[] = new Array(n);
  const nums: (number | null)[] = new Array(n);
  let numeric = true;
  let seen = 0;
  for (let i = 0; i < n; i++) {
    const s = raw[i];
    if (s === null || isMissingToken(s)) {
      values[i] = null;
      nums[i] = null;
      continue;
    }
    seen++;
    values[i] = s;
    if (numeric) {
      const v = /^[+-]?0\d/.test(s.trim()) ? null : parseNumber(s); // "007" is an identifier, not a number
      if (v === null) numeric = false;
      else nums[i] = v;
    }
  }
  if (numeric && seen > 0) return { name, type: "number", values: nums };
  return { name, type: "text", values };
}

/** Clean up header names: trim, fill blanks, make duplicates unique. */
export function cleanHeaders(headers: string[]): string[] {
  const used = new Set<string>();
  return headers.map((h, i) => {
    let base = (h ?? "").replace(/^\uFEFF/, "").trim() || `col_${i + 1}`;
    let name = base;
    for (let k = 2; used.has(name); k++) name = `${base}_${k}`;
    used.add(name);
    return name;
  });
}

export function buildDataset(name: string, headers: string[], cols: (string | null)[][]): Dataset {
  const rows = cols.length ? cols[0].length : 0;
  const names = cleanHeaders(headers);
  return { name, rows, columns: names.map((h, j) => buildColumn(h, cols[j])) };
}

/* -------------------------------------------------------------- Dataset helpers */

export const getCol = (ds: Dataset, name: string) => ds.columns.find((c) => c.name === name);
export const numericCols = (ds: Dataset) => ds.columns.filter((c) => c.type === "number");
export const textCols = (ds: Dataset) => ds.columns.filter((c) => c.type === "text");

export function numbers(c: Column): number[] {
  const out: number[] = [];
  for (const v of c.values) if (typeof v === "number") out.push(v);
  return out;
}

export const missingCount = (c: Column) => c.values.reduce<number>((n, v) => (v === null ? n + 1 : n), 0);

export function uniqueName(ds: Dataset, base: string): string {
  const used = new Set(ds.columns.map((c) => c.name));
  let name = base;
  for (let k = 2; used.has(name); k++) name = `${base}_${k}`;
  return name;
}

export function selectRows(ds: Dataset, idx: number[]): Dataset {
  return {
    name: ds.name,
    rows: idx.length,
    columns: ds.columns.map((c) => ({ ...c, values: idx.map((i) => c.values[i]) })),
  };
}

export function withColumns(ds: Dataset, columns: Column[]): Dataset {
  return { name: ds.name, rows: ds.rows, columns };
}

/** Indices of rows where every named column has a value. */
export function completeRows(ds: Dataset, names: string[]): number[] {
  const cols = names.map((n) => getCol(ds, n)!.values);
  const idx: number[] = [];
  outer: for (let i = 0; i < ds.rows; i++) {
    for (const v of cols) if (v[i] === null) continue outer;
    idx.push(i);
  }
  return idx;
}

/** result[j][k] = value of names[j] in row idx[k]. All named columns must be numeric. */
export function numMatrix(ds: Dataset, names: string[], idx: number[]): number[][] {
  return names.map((n) => {
    const v = getCol(ds, n)!.values;
    return idx.map((i) => v[i] as number);
  });
}

/** Message when a named column is missing or is not numeric, otherwise null. */
export function requireNumeric(ds: Dataset, names: string[]): string | null {
  for (const n of names) {
    const c = getCol(ds, n);
    if (!c) return `Column "${n}" was not found.`;
    if (c.type !== "number") return `Column "${n}" is text. Convert it to a number in Clean, or encode it in Transform.`;
  }
  return null;
}

/* ------------------------------------------------------------------- Numbers */

export const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : NaN);
export function variance(a: number[]): number {
  if (a.length < 2) return NaN;
  const m = mean(a);
  let s = 0;
  for (const v of a) s += (v - m) * (v - m);
  return s / (a.length - 1);
}
export const sd = (a: number[]) => Math.sqrt(variance(a));
export const sortedCopy = (a: number[]) => Float64Array.from(a).sort();

/** Quantile of an ascending array, linear interpolation (type 7, the Excel/R default). */
export function quantileSorted(s: ArrayLike<number>, q: number): number {
  const n = s.length;
  if (!n) return NaN;
  const pos = (n - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

/** Seeded random numbers, so results can be repeated. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(n: number, rng: () => number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function fmtNum(x: number | null | undefined, sig = 4): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e9 || a < 1e-4) return x.toExponential(sig - 1);
  return String(Number(x.toPrecision(sig)));
}

export function fmtP(p: number): string {
  if (!Number.isFinite(p)) return "—";
  return p < 0.0001 ? "<0.0001" : p.toFixed(4);
}

export const fmtCell = (v: Cell) => (v === null ? "" : typeof v === "number" ? fmtNum(v, 6) : v);
