// Data cleaning operations. Each returns a new dataset and a one-line note, or an error message. Pure TypeScript.
import {
  getCol, mean, parseLooseNumber, quantileSorted, selectRows, sd, sortedCopy, withColumns, fmtNum,
  type Cell, type Column, type Dataset, type OpResult,
} from "./data-core";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function dropDuplicates(ds: Dataset): OpResult {
  const seen = new Set<string>();
  const keep: number[] = [];
  for (let i = 0; i < ds.rows; i++) {
    const key = ds.columns.map((c) => (c.values[i] === null ? "\u0000" : String(c.values[i]))).join("\u0001");
    if (!seen.has(key)) {
      seen.add(key);
      keep.push(i);
    }
  }
  const removed = ds.rows - keep.length;
  if (!removed) return "There are no duplicate rows.";
  return { ds: selectRows(ds, keep), note: `Removed ${plural(removed, "duplicate row")}` };
}

/** Drop rows that have a missing value in any of the named columns (all columns when none are named). */
export function dropMissingRows(ds: Dataset, names: string[]): OpResult {
  const cols = (names.length ? names : ds.columns.map((c) => c.name)).map((n) => getCol(ds, n)!);
  const keep: number[] = [];
  for (let i = 0; i < ds.rows; i++) if (cols.every((c) => c.values[i] !== null)) keep.push(i);
  const removed = ds.rows - keep.length;
  if (!removed) return "No rows have missing values in the chosen columns.";
  if (!keep.length) return "Every row has a missing value in the chosen columns. Nothing would be left.";
  return { ds: selectRows(ds, keep), note: `Removed ${plural(removed, "row")} with missing values (${names.length ? names.join(", ") : "any column"})` };
}

export type FillMethod = "mean" | "median" | "mode" | "constant";

export function fillMissing(ds: Dataset, name: string, method: FillMethod, constant: string): OpResult {
  const c = getCol(ds, name);
  if (!c) return `Column "${name}" was not found.`;
  const missing = c.values.filter((v) => v === null).length;
  if (!missing) return `Column "${name}" has no missing values.`;
  let fill: Cell;
  if (method === "mean" || method === "median") {
    if (c.type !== "number") return `${method === "mean" ? "Mean" : "Median"} needs a number column. Use mode or a constant for text.`;
    const nums = c.values.filter((v): v is number => typeof v === "number");
    if (!nums.length) return `Column "${name}" has no values to take the ${method} of.`;
    fill = method === "mean" ? mean(nums) : quantileSorted(sortedCopy(nums), 0.5);
  } else if (method === "mode") {
    const counts = new Map<Cell, number>();
    for (const v of c.values) if (v !== null) counts.set(v, (counts.get(v) ?? 0) + 1);
    let best: Cell = null;
    let bestN = 0;
    for (const [v, n] of counts) {
      if (n > bestN) {
        best = v;
        bestN = n;
      }
    }
    if (best === null) return `Column "${name}" has no values to take the mode of.`;
    fill = best;
  } else {
    if (constant.trim() === "") return "Enter the value to fill with.";
    if (c.type === "number") {
      const v = parseLooseNumber(constant);
      if (v === null) return `"${constant}" is not a number, but column "${name}" is numeric.`;
      fill = v;
    } else fill = constant;
  }
  const values = c.values.map((v) => (v === null ? fill : v));
  const columns = ds.columns.map((x) => (x === c ? { ...x, values } : x));
  return { ds: withColumns(ds, columns), note: `Filled ${plural(missing, "missing value")} in ${name} with ${method === "constant" ? "the constant" : method} (${typeof fill === "number" ? fmtNum(fill) : fill})` };
}

/** Trim ends, collapse repeated spaces, and turn empty text into missing values in every text column. */
export function trimText(ds: Dataset): OpResult {
  let changed = 0;
  const columns = ds.columns.map((c) => {
    if (c.type !== "text") return c;
    const values = c.values.map((v) => {
      if (typeof v !== "string") return v;
      const t = v.replace(/\s+/g, " ").trim();
      if (t !== v) changed++;
      return t === "" ? null : t;
    });
    return { ...c, values };
  });
  if (!changed) return "Text columns have no extra spaces.";
  return { ds: withColumns(ds, columns), note: `Trimmed spaces in ${plural(changed, "cell")}` };
}

export type CaseMode = "lower" | "upper" | "title";

export function changeCase(ds: Dataset, name: string, mode: CaseMode): OpResult {
  const c = getCol(ds, name);
  if (!c) return `Column "${name}" was not found.`;
  if (c.type !== "text") return `Column "${name}" is numeric. Case only applies to text.`;
  const f = (s: string) =>
    mode === "lower" ? s.toLowerCase() : mode === "upper" ? s.toUpperCase() : s.toLowerCase().replace(/(^|[\s\-/'(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  let changed = 0;
  const values = c.values.map((v) => {
    if (typeof v !== "string") return v;
    const t = f(v);
    if (t !== v) changed++;
    return t;
  });
  if (!changed) return `Column "${name}" already has that case.`;
  const distinctBefore = new Set(c.values).size;
  const distinctAfter = new Set(values).size;
  return { ds: withColumns(ds, ds.columns.map((x) => (x === c ? { ...x, values } : x))), note: `Set ${name} to ${mode} case (${distinctBefore} → ${distinctAfter} distinct values)` };
}

export function convertType(ds: Dataset, name: string, to: "number" | "text"): OpResult {
  const c = getCol(ds, name);
  if (!c) return `Column "${name}" was not found.`;
  if (c.type === to) return `Column "${name}" is already ${to === "number" ? "numeric" : "text"}.`;
  let next: Column;
  let note: string;
  if (to === "number") {
    let lost = 0;
    const values = c.values.map((v) => {
      if (v === null) return null;
      const n = parseLooseNumber(String(v));
      if (n === null) lost++;
      return n;
    });
    if (lost === c.values.filter((v) => v !== null).length) return `None of the values in "${name}" can be read as numbers.`;
    next = { name, type: "number", values };
    note = `Converted ${name} to number${lost ? `; ${plural(lost, "value")} that were not numbers became missing` : ""}`;
  } else {
    next = { name, type: "text", values: c.values.map((v) => (v === null ? null : String(v))) };
    note = `Converted ${name} to text`;
  }
  return { ds: withColumns(ds, ds.columns.map((x) => (x === c ? next : x))), note };
}

export function removeOutliers(ds: Dataset, name: string, method: "iqr" | "z", k: number): OpResult {
  const c = getCol(ds, name);
  if (!c || c.type !== "number") return "Choose a numeric column.";
  const nums = c.values.filter((v): v is number => typeof v === "number");
  if (nums.length < 4) return "Not enough values to find outliers.";
  let lo: number;
  let hi: number;
  let rule: string;
  if (method === "iqr") {
    const s = sortedCopy(nums);
    const q1 = quantileSorted(s, 0.25);
    const q3 = quantileSorted(s, 0.75);
    lo = q1 - k * (q3 - q1);
    hi = q3 + k * (q3 - q1);
    rule = `outside ${fmtNum(lo)} to ${fmtNum(hi)} (${k} × IQR)`;
  } else {
    const m = mean(nums);
    const s = sd(nums);
    lo = m - k * s;
    hi = m + k * s;
    rule = `more than ${k} SD from the mean (${fmtNum(lo)} to ${fmtNum(hi)})`;
  }
  const keep: number[] = [];
  for (let i = 0; i < ds.rows; i++) {
    const v = c.values[i];
    if (typeof v !== "number" || (v >= lo && v <= hi)) keep.push(i);
  }
  const removed = ds.rows - keep.length;
  if (!removed) return `No outliers found in "${name}" with that rule.`;
  return { ds: selectRows(ds, keep), note: `Removed ${plural(removed, "outlier row")} from ${name}, ${rule}` };
}

export function dropColumns(ds: Dataset, names: string[]): OpResult {
  if (!names.length) return "Tick at least one column.";
  const columns = ds.columns.filter((c) => !names.includes(c.name));
  if (!columns.length) return "That would remove every column.";
  return { ds: withColumns(ds, columns), note: `Dropped ${plural(names.length, "column")}: ${names.join(", ")}` };
}

export function renameColumn(ds: Dataset, name: string, to: string): OpResult {
  const t = to.trim();
  if (!t) return "Enter a new name.";
  if (t !== name && ds.columns.some((c) => c.name === t)) return `A column named "${t}" already exists.`;
  return { ds: withColumns(ds, ds.columns.map((c) => (c.name === name ? { ...c, name: t } : c))), note: `Renamed ${name} to ${t}` };
}
