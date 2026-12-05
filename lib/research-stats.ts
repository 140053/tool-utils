// Pure helpers for the Research Tools page (CRD one-way ANOVA, F tables, recovery, cost, etc.)

export function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const cj of c) ser += cj / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 300, EPS = 3e-12, FPMIN = 1e-300;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

export function ibeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Upper-tail probability P(F > f). */
export function fPValue(f: number, df1: number, df2: number): number {
  if (!isFinite(f) || f <= 0) return 1;
  return ibeta(df2 / (df2 + df1 * f), df2 / 2, df1 / 2);
}

/** Tabular (critical) F for a given alpha, found by bisection. */
export function fCritical(alpha: number, df1: number, df2: number): number {
  let lo = 0, hi = 1000;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (fPValue(mid, df1, df2) > alpha) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface AnovaResult {
  t: number; n: number; N: number;
  totals: number[]; means: number[];
  grandTotal: number; grandMean: number; cf: number;
  dfT: number; dfE: number; dfTot: number;
  ssT: number; ssE: number; ssTot: number;
  msT: number; msE: number;
  f: number; p: number; f05: number; f01: number;
  cv: number; se: number;
  sig: "ns" | "5%" | "1%";
}

/** One-way CRD ANOVA from treatment totals, observations per treatment (equal), and the sum of squared observations. */
export function anovaFromSummary(totals: number[], n: number, sumSq: number): AnovaResult | null {
  const t = totals.length;
  if (t < 2 || n < 2) return null;
  const N = t * n;
  const grandTotal = totals.reduce((a, b) => a + b, 0);
  const cf = (grandTotal * grandTotal) / N;
  const ssT = totals.reduce((a, v) => a + (v * v) / n, 0) - cf;
  const ssTot = sumSq - cf;
  const ssE = ssTot - ssT;
  const dfT = t - 1, dfE = N - t, dfTot = N - 1;
  if (dfE <= 0 || ssE < 0) return null;
  const msT = ssT / dfT, msE = ssE / dfE;
  const f = msT / msE;
  const p = fPValue(f, dfT, dfE);
  const f05 = fCritical(0.05, dfT, dfE), f01 = fCritical(0.01, dfT, dfE);
  const grandMean = grandTotal / N;
  return {
    t, n, N, totals, means: totals.map((v) => v / n), grandTotal, grandMean, cf,
    dfT, dfE, dfTot, ssT, ssE, ssTot, msT, msE, f, p, f05, f01,
    cv: (Math.sqrt(msE) / grandMean) * 100,
    se: Math.sqrt(msE / n),
    sig: f > f01 ? "1%" : f > f05 ? "5%" : "ns",
  };
}

/** Parse a pasted matrix: one panelist/replicate per row, one treatment per column. */
export function parseMatrix(text: string): { rows: number[][]; error?: string } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows: number[][] = [];
  for (let i = 0; i < lines.length; i++) {
    const cells = lines[i].split(/[\t,; ]+/).filter(Boolean);
    const nums = cells.map(Number);
    if (nums.some((v) => !isFinite(v))) {
      // allow a header row of text on the first line
      if (i === 0) continue;
      return { rows: [], error: `Row ${i + 1} has a non-numeric value.` };
    }
    rows.push(nums);
  }
  if (!rows.length) return { rows: [], error: "No data yet." };
  const w = rows[0].length;
  if (rows.some((r) => r.length !== w)) return { rows: [], error: "Every row must have the same number of columns." };
  return { rows };
}

export function anovaFromMatrix(rows: number[][]): AnovaResult | null {
  const t = rows[0]?.length ?? 0;
  const n = rows.length;
  const totals = Array.from({ length: t }, (_, j) => rows.reduce((a, r) => a + r[j], 0));
  const sumSq = rows.reduce((a, r) => a + r.reduce((b, v) => b + v * v, 0), 0);
  return anovaFromSummary(totals, n, sumSq);
}

export const cookingRecovery = (cooked: number, mix: number) => (mix > 0 ? (cooked / mix) * 100 : NaN);
export const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : NaN);

/** CFU per mL = colonies x dilution factor / volume plated. dilutionExp: 3 means a 10^-3 dilution. */
export const cfuPerMl = (colonies: number, dilutionExp: number, volumeMl: number) =>
  volumeMl > 0 ? (colonies * Math.pow(10, dilutionExp)) / volumeMl : NaN;

/* ------------------------------------------------------------------ *
 * Other designs: RCBD, Latin Square, two-factor Factorial (CRD-based)
 * ------------------------------------------------------------------ */

export interface AnovaRow {
  source: string; df: number; ss: number; ms: number;
  f?: number; p?: number; f05?: number; f01?: number; sig?: "ns" | "5%" | "1%";
}
export interface DesignResult {
  design: string;
  rows: AnovaRow[];
  grandMean: number; N: number; cv: number;
  /** marginal means, e.g. [{ title: "Treatment", items: [{ name, mean }] }] */
  means: { title: string; items: { name: string; mean: number }[] }[];
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Build a source row; pass mse/dfe to get F, p and tabular F. */
function makeRow(source: string, df: number, ss: number, mse?: number, dfe?: number): AnovaRow {
  const ms = ss / df;
  const row: AnovaRow = { source, df, ss, ms };
  if (mse !== undefined && dfe !== undefined && mse > 0) {
    const f = ms / mse;
    const f05 = fCritical(0.05, df, dfe), f01 = fCritical(0.01, df, dfe);
    Object.assign(row, { f, p: fPValue(f, df, dfe), f05, f01, sig: f > f01 ? "1%" : f > f05 ? "5%" : "ns" });
  }
  return row;
}

function finish(design: string, rows: AnovaRow[], grand: number, N: number, mse: number, means: DesignResult["means"]): DesignResult {
  const gm = grand / N;
  return { design, rows, grandMean: gm, N, cv: (Math.sqrt(mse) / gm) * 100, means };
}

/** Randomized Complete Block Design: rows = blocks, columns = treatments (one value per cell). */
export function anovaRcbd(data: number[][], treatNames: string[] = [], blockNames: string[] = []): DesignResult | string {
  const b = data.length, t = data[0]?.length ?? 0;
  if (b < 2 || t < 2) return "Need at least 2 blocks (rows) and 2 treatments (columns).";
  const N = b * t;
  const G = sum(data.map(sum));
  const cf = (G * G) / N;
  const trtTot = Array.from({ length: t }, (_, j) => sum(data.map((r) => r[j])));
  const blkTot = data.map(sum);
  const ssTot = sum(data.map((r) => sum(r.map((v) => v * v)))) - cf;
  const ssT = sum(trtTot.map((v) => (v * v) / b)) - cf;
  const ssB = sum(blkTot.map((v) => (v * v) / t)) - cf;
  const ssE = ssTot - ssT - ssB;
  const dfE = (t - 1) * (b - 1);
  const mse = ssE / dfE;
  return finish("RCBD", [
    makeRow("Block", b - 1, ssB, mse, dfE),
    makeRow("Treatment", t - 1, ssT, mse, dfE),
    { source: "Error", df: dfE, ss: ssE, ms: mse },
    { source: "Total", df: N - 1, ss: ssTot, ms: NaN },
  ], G, N, mse, [
    { title: "Treatment means", items: trtTot.map((v, j) => ({ name: treatNames[j] || `T${j + 1}`, mean: v / b })) },
    { title: "Block means", items: blkTot.map((v, i) => ({ name: blockNames[i] || `B${i + 1}`, mean: v / t })) },
  ]);
}

/** Latin Square Design: n x n values and an n x n grid of treatment labels. */
export function anovaLatin(values: number[][], labels: string[][]): DesignResult | string {
  const n = values.length;
  if (n < 3) return "A Latin square needs at least 3 rows, columns and treatments.";
  if (values.some((r) => r.length !== n) || labels.length !== n || labels.some((r) => r.length !== n))
    return "Values and treatment labels must both be square (n × n) and the same size.";
  const names = Array.from(new Set(labels.flat()));
  if (names.length !== n) return `Found ${names.length} distinct treatments; a ${n} × ${n} square needs exactly ${n}.`;
  for (let i = 0; i < n; i++) {
    if (new Set(labels[i]).size !== n) return `Row ${i + 1} must contain each treatment exactly once.`;
    if (new Set(labels.map((r) => r[i])).size !== n) return `Column ${i + 1} must contain each treatment exactly once.`;
  }
  const N = n * n;
  const G = sum(values.map(sum));
  const cf = (G * G) / N;
  const rowTot = values.map(sum);
  const colTot = Array.from({ length: n }, (_, j) => sum(values.map((r) => r[j])));
  const trtTot = names.map((nm) => {
    let s = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (labels[i][j] === nm) s += values[i][j];
    return s;
  });
  const ssTot = sum(values.map((r) => sum(r.map((v) => v * v)))) - cf;
  const ssR = sum(rowTot.map((v) => (v * v) / n)) - cf;
  const ssC = sum(colTot.map((v) => (v * v) / n)) - cf;
  const ssT = sum(trtTot.map((v) => (v * v) / n)) - cf;
  const ssE = ssTot - ssR - ssC - ssT;
  const dfE = (n - 1) * (n - 2);
  const mse = ssE / dfE;
  return finish("Latin Square", [
    makeRow("Row", n - 1, ssR, mse, dfE),
    makeRow("Column", n - 1, ssC, mse, dfE),
    makeRow("Treatment", n - 1, ssT, mse, dfE),
    { source: "Error", df: dfE, ss: ssE, ms: mse },
    { source: "Total", df: N - 1, ss: ssTot, ms: NaN },
  ], G, N, mse, [
    { title: "Treatment means", items: names.map((nm, k) => ({ name: nm, mean: trtTot[k] / n })) },
  ]);
}

export interface FactorialObs { a: string; b: string; y: number }

/** Two-factor factorial in a CRD with equal replication, including the A × B interaction. */
export function anovaFactorial(obs: FactorialObs[], nameA = "A", nameB = "B"): DesignResult | string {
  const A = Array.from(new Set(obs.map((o) => o.a)));
  const B = Array.from(new Set(obs.map((o) => o.b)));
  const a = A.length, b = B.length;
  if (a < 2 || b < 2) return "Each factor needs at least 2 levels.";
  const cell = new Map<string, number[]>();
  for (const o of obs) {
    const k = `${o.a}\u0000${o.b}`;
    cell.set(k, [...(cell.get(k) ?? []), o.y]);
  }
  const r = cell.get(`${A[0]}\u0000${B[0]}`)?.length ?? 0;
  if (r < 2) return "Need at least 2 replicates per combination to estimate error.";
  for (const x of A) for (const y of B) {
    if ((cell.get(`${x}\u0000${y}`)?.length ?? 0) !== r) return `Unbalanced data: every ${nameA} × ${nameB} combination needs exactly ${r} values.`;
  }
  const N = a * b * r;
  const G = sum(obs.map((o) => o.y));
  const cf = (G * G) / N;
  const aTot = A.map((x) => sum(obs.filter((o) => o.a === x).map((o) => o.y)));
  const bTot = B.map((y) => sum(obs.filter((o) => o.b === y).map((o) => o.y)));
  const cellTot = [...cell.values()].map(sum);
  const ssTot = sum(obs.map((o) => o.y * o.y)) - cf;
  const ssA = sum(aTot.map((v) => (v * v) / (b * r))) - cf;
  const ssB = sum(bTot.map((v) => (v * v) / (a * r))) - cf;
  const ssCells = sum(cellTot.map((v) => (v * v) / r)) - cf;
  const ssAB = ssCells - ssA - ssB;
  const ssE = ssTot - ssCells;
  const dfE = a * b * (r - 1);
  const mse = ssE / dfE;
  return finish("Factorial", [
    makeRow(nameA, a - 1, ssA, mse, dfE),
    makeRow(nameB, b - 1, ssB, mse, dfE),
    makeRow(`${nameA} × ${nameB}`, (a - 1) * (b - 1), ssAB, mse, dfE),
    { source: "Error", df: dfE, ss: ssE, ms: mse },
    { source: "Total", df: N - 1, ss: ssTot, ms: NaN },
  ], G, N, mse, [
    { title: `${nameA} means`, items: A.map((x, i) => ({ name: x, mean: aTot[i] / (b * r) })) },
    { title: `${nameB} means`, items: B.map((y, i) => ({ name: y, mean: bTot[i] / (a * r) })) },
    {
      title: `${nameA} × ${nameB} cell means`,
      items: A.flatMap((x) => B.map((y) => ({ name: `${x} · ${y}`, mean: sum(cell.get(`${x}\u0000${y}`)!) / r }))),
    },
  ]);
}

/** Parse a grid of words (e.g. treatment letters) separated by spaces, tabs or commas. */
export function parseWordGrid(text: string): string[][] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(/[\t,; ]+/).filter(Boolean));
}

/** Parse long-format rows: "levelA levelB value" (tab, comma or space separated). A text header line is skipped. */
export function parseLong(text: string): { obs: FactorialObs[]; header?: string[]; error?: string } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const obs: FactorialObs[] = [];
  let header: string[] | undefined;
  for (let i = 0; i < lines.length; i++) {
    const c = lines[i].split(/[\t,;]+|\s+/).filter(Boolean);
    if (c.length !== 3) return { obs: [], error: `Line ${i + 1}: expected 3 columns (factor A, factor B, value).` };
    const y = Number(c[2]);
    if (!Number.isFinite(y)) {
      if (i === 0) { header = c; continue; }
      return { obs: [], error: `Line ${i + 1}: value "${c[2]}" is not a number.` };
    }
    obs.push({ a: c[0], b: c[1], y });
  }
  return obs.length ? { obs, header } : { obs: [], error: "No data yet." };
}
