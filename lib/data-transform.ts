// Data transformation operations. Each returns a new dataset and a one-line note, or an error message. Pure TypeScript.
import {
  getCol, mean, mulberry32, quantileSorted, selectRows, sd, shuffled, sortedCopy, uniqueName, withColumns, fmtNum, parseLooseNumber,
  type Cell, type Dataset, type OpResult,
} from "./data-core";

export type UnaryKind = "zscore" | "minmax" | "log" | "log1p" | "sqrt" | "square";

export const UNARY_LABEL: Record<UnaryKind, string> = {
  zscore: "Standardize (z-score)",
  minmax: "Rescale to 0–1 (min–max)",
  log: "Natural log",
  log1p: "Log(1 + x)",
  sqrt: "Square root",
  square: "Square",
};

const SUFFIX: Record<UnaryKind, string> = { zscore: "z", minmax: "scaled", log: "log", log1p: "log1p", sqrt: "sqrt", square: "sq" };

/** Apply one function to each chosen numeric column. Adds new columns, or replaces the originals. */
export function applyUnary(ds: Dataset, names: string[], kind: UnaryKind, replace: boolean): OpResult {
  if (!names.length) return "Tick at least one numeric column.";
  const columns = [...ds.columns];
  let invalid = 0;
  const added: string[] = [];
  for (const name of names) {
    const c = getCol(ds, name);
    if (!c || c.type !== "number") return `Column "${name}" is not numeric.`;
    const nums = c.values.filter((v): v is number => typeof v === "number");
    if (!nums.length) return `Column "${name}" has no values.`;
    let f: (x: number) => number;
    if (kind === "zscore") {
      const m = mean(nums);
      const s = sd(nums);
      if (!(s > 0)) return `Column "${name}" has no spread (all values equal), so it cannot be standardized.`;
      f = (x) => (x - m) / s;
    } else if (kind === "minmax") {
      let mn = Infinity;
      let mx = -Infinity;
      for (const v of nums) {
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      if (!(mx > mn)) return `Column "${name}" has no spread (all values equal).`;
      f = (x) => (x - mn) / (mx - mn);
    } else if (kind === "log") f = (x) => (x > 0 ? Math.log(x) : NaN);
    else if (kind === "log1p") f = (x) => (x > -1 ? Math.log1p(x) : NaN);
    else if (kind === "sqrt") f = (x) => (x >= 0 ? Math.sqrt(x) : NaN);
    else f = (x) => x * x;
    const values: Cell[] = c.values.map((v) => {
      if (typeof v !== "number") return null;
      const r = f(v);
      if (Number.isNaN(r)) {
        invalid++;
        return null;
      }
      return r;
    });
    if (replace) columns[columns.findIndex((x) => x === c)] = { ...c, values };
    else {
      const nm = uniqueName(withColumns(ds, columns), `${name}_${SUFFIX[kind]}`);
      columns.push({ name: nm, type: "number", values });
      added.push(nm);
    }
  }
  const note = `${UNARY_LABEL[kind]} on ${names.join(", ")}${replace ? " (replaced)" : ` → ${added.join(", ")}`}${invalid ? `; ${invalid.toLocaleString("en-US")} invalid values became missing` : ""}`;
  return { ds: withColumns(ds, columns), note };
}

export function oneHot(ds: Dataset, name: string, dropFirst: boolean): OpResult {
  const c = getCol(ds, name);
  if (!c) return `Column "${name}" was not found.`;
  const levels = [...new Set(c.values.filter((v) => v !== null).map(String))].sort();
  if (levels.length < 2) return `Column "${name}" has fewer than two levels.`;
  if (levels.length > 30) return `Column "${name}" has ${levels.length} levels. One-hot encoding is limited to 30; group the rare levels first.`;
  const use = dropFirst ? levels.slice(1) : levels;
  const columns = [...ds.columns];
  for (const lv of use) {
    columns.push({
      name: uniqueName(withColumns(ds, columns), `${name}=${lv}`),
      type: "number",
      values: c.values.map((v) => (v === null ? null : String(v) === lv ? 1 : 0)),
    });
  }
  return { ds: withColumns(ds, columns), note: `One-hot encoded ${name} into ${use.length} columns${dropFirst ? ` (reference level "${levels[0]}")` : ""}` };
}

export function binColumn(ds: Dataset, name: string, bins: number, method: "width" | "quantile"): OpResult {
  const c = getCol(ds, name);
  if (!c || c.type !== "number") return "Choose a numeric column.";
  if (!Number.isInteger(bins) || bins < 2 || bins > 50) return "Use between 2 and 50 bins.";
  const nums = c.values.filter((v): v is number => typeof v === "number");
  if (nums.length < bins) return "Not enough values for that many bins.";
  const s = sortedCopy(nums);
  let edges: number[] = [];
  if (method === "width") {
    const lo = s[0], hi = s[s.length - 1];
    if (!(hi > lo)) return `Column "${name}" has no spread.`;
    edges = Array.from({ length: bins + 1 }, (_, i) => lo + ((hi - lo) * i) / bins);
  } else {
    edges = Array.from({ length: bins + 1 }, (_, i) => quantileSorted(s, i / bins));
    edges = edges.filter((e, i) => i === 0 || e > edges[i - 1]);
    if (edges.length < 3) return "Too many repeated values to cut into equal-count bins. Try equal-width bins.";
  }
  const nb = edges.length - 1;
  const labels = Array.from({ length: nb }, (_, i) => `${i + 1}: [${fmtNum(edges[i], 3)}, ${fmtNum(edges[i + 1], 3)}${i === nb - 1 ? "]" : ")"}`);
  const values = c.values.map((v) => {
    if (typeof v !== "number") return null;
    let b = nb - 1;
    for (let i = 1; i < nb; i++) if (v < edges[i]) { b = i - 1; break; }
    return labels[b];
  });
  const nm = uniqueName(ds, `${name}_bin`);
  return { ds: withColumns(ds, [...ds.columns, { name: nm, type: "text", values }]), note: `Binned ${name} into ${nb} ${method === "width" ? "equal-width" : "equal-count"} groups → ${nm}` };
}

export type Operand = { col: string } | { value: number };
export type ArithOp = "+" | "−" | "×" | "÷";

export function deriveColumn(ds: Dataset, newName: string, a: Operand, op: ArithOp, b: Operand): OpResult {
  const nm = newName.trim();
  if (!nm) return "Enter a name for the new column.";
  if (ds.columns.some((c) => c.name === nm)) return `A column named "${nm}" already exists.`;
  const get = (o: Operand): ((i: number) => number | null) | string => {
    if ("value" in o) {
      if (!Number.isFinite(o.value)) return "Enter a number for the constant.";
      return () => o.value;
    }
    const c = getCol(ds, o.col);
    if (!c || c.type !== "number") return `Column "${o.col}" is not numeric.`;
    return (i) => c.values[i] as number | null;
  };
  const fa = get(a);
  const fb = get(b);
  if (typeof fa === "string") return fa;
  if (typeof fb === "string") return fb;
  let invalid = 0;
  const values: Cell[] = new Array(ds.rows);
  for (let i = 0; i < ds.rows; i++) {
    const x = fa(i), y = fb(i);
    if (x === null || y === null) { values[i] = null; continue; }
    const r = op === "+" ? x + y : op === "−" ? x - y : op === "×" ? x * y : y === 0 ? NaN : x / y;
    if (!Number.isFinite(r)) { invalid++; values[i] = null; } else values[i] = r;
  }
  const label = (o: Operand) => ("col" in o ? o.col : fmtNum(o.value));
  return { ds: withColumns(ds, [...ds.columns, { name: nm, type: "number", values }]), note: `New column ${nm} = ${label(a)} ${op} ${label(b)}${invalid ? `; ${invalid} undefined results became missing` : ""}` };
}

export type FilterOp = "=" | "≠" | ">" | "≥" | "<" | "≤" | "contains" | "is missing" | "is not missing";
export const FILTER_OPS: FilterOp[] = ["=", "≠", ">", "≥", "<", "≤", "contains", "is missing", "is not missing"];

export function filterRows(ds: Dataset, name: string, op: FilterOp, value: string): OpResult {
  const c = getCol(ds, name);
  if (!c) return `Column "${name}" was not found.`;
  const needsValue = op !== "is missing" && op !== "is not missing";
  if (needsValue && value.trim() === "") return "Enter a value to compare with.";
  const num = c.type === "number" && needsValue && op !== "contains" ? parseLooseNumber(value) : null;
  if (c.type === "number" && needsValue && op !== "contains" && num === null) return `"${value}" is not a number, but "${name}" is numeric.`;
  const test = (v: Cell): boolean => {
    if (op === "is missing") return v === null;
    if (op === "is not missing") return v !== null;
    if (v === null) return false;
    if (op === "contains") return String(v).toLowerCase().includes(value.trim().toLowerCase());
    const x: number | string = c.type === "number" ? (v as number) : String(v);
    const y: number | string = c.type === "number" ? (num as number) : value.trim();
    if (c.type === "text" && (op === "=" || op === "≠")) {
      const same = String(x).toLowerCase() === String(y).toLowerCase();
      return op === "=" ? same : !same;
    }
    return op === "=" ? x === y : op === "≠" ? x !== y : op === ">" ? x > y : op === "≥" ? x >= y : op === "<" ? x < y : x <= y;
  };
  const keep: number[] = [];
  for (let i = 0; i < ds.rows; i++) if (test(c.values[i])) keep.push(i);
  if (!keep.length) return "No rows match. The dataset was left unchanged.";
  if (keep.length === ds.rows) return "Every row matches, so nothing would change.";
  return { ds: selectRows(ds, keep), note: `Kept ${keep.length.toLocaleString("en-US")} of ${ds.rows.toLocaleString("en-US")} rows where ${name} ${op}${op === "is missing" || op === "is not missing" ? "" : ` ${value.trim()}`}` };
}

export function sortRows(ds: Dataset, name: string, descending: boolean): OpResult {
  const c = getCol(ds, name);
  if (!c) return `Column "${name}" was not found.`;
  const idx = Array.from({ length: ds.rows }, (_, i) => i);
  const dir = descending ? -1 : 1;
  idx.sort((i, j) => {
    const a = c.values[i], b = c.values[j];
    if (a === null && b === null) return i - j;
    if (a === null) return 1;
    if (b === null) return -1;
    const r = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
    return r === 0 ? i - j : r * dir;
  });
  return { ds: selectRows(ds, idx), note: `Sorted by ${name} (${descending ? "high to low" : "low to high"}; missing last)` };
}

export function sampleRows(ds: Dataset, n: number, seed: number): OpResult {
  if (!Number.isInteger(n) || n < 1) return "Enter a whole number of rows.";
  if (n >= ds.rows) return `The dataset already has only ${ds.rows.toLocaleString("en-US")} rows.`;
  const idx = shuffled(ds.rows, mulberry32(seed)).slice(0, n).sort((a, b) => a - b);
  return { ds: selectRows(ds, idx), note: `Random sample of ${n.toLocaleString("en-US")} rows (seed ${seed})` };
}
