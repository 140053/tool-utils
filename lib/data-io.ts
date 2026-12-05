// Reading CSV, JSON and Excel (.xlsx) files into a Dataset, and writing CSV. Pure TypeScript, no React.
import { LIMITS, buildDataset, type Dataset } from "./data-core";

/* ---------------------------------------------------------------------- CSV */

export function detectDelimiter(text: string): string {
  const sample = text.slice(0, 20000);
  let best = ",";
  let bestScore = -1;
  for (const d of [",", ";", "\t", "|"]) {
    const counts: number[] = [];
    let inQ = false;
    let c = 0;
    for (let i = 0; i < sample.length && counts.length < 10; i++) {
      const ch = sample[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ) {
        if (ch === d) c++;
        else if (ch === "\n") {
          counts.push(c);
          c = 0;
        }
      }
    }
    if (!counts.length) counts.push(c);
    const first = counts[0];
    if (first === 0) continue;
    const score = counts.filter((n) => n === first).length * 1000 + first;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

/** RFC 4180 style parser: quoted fields, doubled quotes, CRLF or LF, blank lines skipped. */
export function parseDelimited(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  const n = text.length;
  const D = delim.charCodeAt(0);
  let row: string[] = [];
  let i = 0;
  while (i < n) {
    let value: string;
    if (text.charCodeAt(i) === 34) {
      let j = i + 1;
      let buf = "";
      for (;;) {
        const k = text.indexOf('"', j);
        if (k === -1) {
          buf += text.slice(j);
          j = n;
          break;
        }
        buf += text.slice(j, k);
        if (text.charCodeAt(k + 1) === 34) {
          buf += '"';
          j = k + 2;
        } else {
          j = k + 1;
          break;
        }
      }
      let k2 = j;
      while (k2 < n) {
        const c = text.charCodeAt(k2);
        if (c === D || c === 10 || c === 13) break;
        k2++;
      }
      value = buf + text.slice(j, k2);
      i = k2;
    } else {
      let k = i;
      while (k < n) {
        const c = text.charCodeAt(k);
        if (c === D || c === 10 || c === 13) break;
        k++;
      }
      value = text.slice(i, k);
      i = k;
    }
    row.push(value);
    if (i >= n) {
      pushRow(rows, row);
      row = [];
      break;
    }
    const c = text.charCodeAt(i);
    if (c === D) {
      i++;
      if (i >= n) {
        row.push("");
        pushRow(rows, row);
        row = [];
      }
    } else {
      if (c === 13 && text.charCodeAt(i + 1) === 10) i++;
      i++;
      pushRow(rows, row);
      row = [];
    }
  }
  return rows;
}

function pushRow(rows: string[][], row: string[]) {
  if (row.length === 1 && row[0].trim() === "") return; // blank line
  if (rows.length > LIMITS.rows) throw new Error(`More than ${LIMITS.rows.toLocaleString("en-US")} rows. Split the file or filter it first.`);
  rows.push(row);
}

/** First row is the header. Short rows are padded with missing values. */
export function tableToDataset(name: string, table: string[][]): Dataset {
  if (!table.length) throw new Error("The file has no rows.");
  const header = table[0];
  const body = table.slice(1);
  let width = header.length;
  for (const r of body) if (r.length > width) width = r.length;
  if (width * body.length > LIMITS.cells) throw new Error("The file has too many cells for the browser. Remove columns or rows first.");
  const headers = Array.from({ length: width }, (_, j) => header[j] ?? "");
  const cols: (string | null)[][] = Array.from({ length: width }, () => new Array(body.length));
  for (let i = 0; i < body.length; i++) {
    const r = body[i];
    for (let j = 0; j < width; j++) cols[j][i] = j < r.length ? r[j] : null;
  }
  return buildDataset(name, headers, cols);
}

export function csvToDataset(name: string, text: string): Dataset {
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  return tableToDataset(name, parseDelimited(t, detectDelimiter(t)));
}

function csvField(s: string): string {
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function datasetToCsv(ds: Dataset): string {
  const lines: string[] = [ds.columns.map((c) => csvField(c.name)).join(",")];
  for (let i = 0; i < ds.rows; i++) {
    const parts: string[] = new Array(ds.columns.length);
    for (let j = 0; j < ds.columns.length; j++) {
      const v = ds.columns[j].values[i];
      parts[j] = v === null ? "" : csvField(typeof v === "number" ? String(v) : v);
    }
    lines.push(parts.join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

/* --------------------------------------------------------------------- JSON */

function cellToString(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

function flatten(obj: Record<string, unknown>, prefix = "", out: Record<string, unknown> = {}, depth = 0) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v) && depth < 2) flatten(v as Record<string, unknown>, key, out, depth + 1);
    else out[key] = v;
  }
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Accepts an array of objects, an array of arrays (first row = header when it is all text),
 * an object of equal-length arrays, an object holding one such array, or one object per line (NDJSON).
 */
export function jsonToDataset(name: string, text: string): Dataset {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    try {
      data = lines.map((l) => JSON.parse(l));
    } catch {
      throw new Error("The file is not valid JSON. Expected an array of records, an object of arrays, or one record per line.");
    }
  }
  if (isObj(data)) {
    const obj: Record<string, unknown> = data;
    const keys = Object.keys(obj);
    const arrays = keys.filter((k) => Array.isArray(obj[k]));
    if (keys.length && arrays.length === keys.length && arrays.every((k) => (obj[k] as unknown[]).every((v) => !isObj(v) && !Array.isArray(v)))) {
      const len = Math.max(...arrays.map((k) => (obj[k] as unknown[]).length));
      return finish(name, keys, keys.map((k) => Array.from({ length: len }, (_, i) => cellToString((obj[k] as unknown[])[i]))));
    }
    const best = arrays.map((k) => obj[k] as unknown[]).sort((a, b) => b.length - a.length)[0];
    data = best ?? [obj];
  }
  if (!Array.isArray(data) || data.length === 0) throw new Error("The JSON file holds no records.");
  if (data.every((r) => Array.isArray(r))) {
    const rows = data as unknown[][];
    const headerRow = rows.length > 1 && rows[0].every((v) => typeof v === "string");
    const width = rows.reduce((w, r) => (r.length > w ? r.length : w), 0);
    const headers = headerRow ? Array.from({ length: width }, (_, j) => String(rows[0][j] ?? "")) : Array.from({ length: width }, () => "");
    const body = headerRow ? rows.slice(1) : rows;
    return finish(name, headers, Array.from({ length: width }, (_, j) => body.map((r) => cellToString(r[j]))));
  }
  const records = (data as unknown[]).map((r) => (isObj(r) ? flatten(r) : { value: r }));
  const headers: string[] = [];
  const seen = new Set<string>();
  for (const r of records) for (const k of Object.keys(r)) if (!seen.has(k)) {
        seen.add(k);
        headers.push(k);
      }
  return finish(name, headers, headers.map((h) => records.map((r) => cellToString(r[h]))));
}

function finish(name: string, headers: string[], cols: (string | null)[][]): Dataset {
  const rows = cols.length ? cols[0].length : 0;
  if (rows > LIMITS.rows) throw new Error(`More than ${LIMITS.rows.toLocaleString("en-US")} records. Filter the file first.`);
  if (rows * cols.length > LIMITS.cells) throw new Error("The file has too many cells for the browser. Remove fields or records first.");
  return buildDataset(name, headers, cols);
}
