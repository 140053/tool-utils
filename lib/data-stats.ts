// Descriptive statistics, correlation, linear and logistic regression. Pure TypeScript.
import {
  completeRows, getCol, mean, numMatrix, quantileSorted, requireNumeric, sd, sortedCopy, sum,
  type Dataset, type Column,
} from "./data-core";
import { leastSquares } from "./linalg";
import { fPValue, normQuantile, normTwoTail, tQuantile, tTwoTail, chi2Sf } from "./stat-dist";

/* ---------------------------------------------------------------- Summaries */

export interface NumSummary {
  name: string; n: number; missing: number; mean: number; sd: number; min: number; q1: number; median: number; q3: number; max: number; skew: number; kurt: number;
}
export interface TextSummary { name: string; n: number; missing: number; unique: number; top: { value: string; count: number }[] }

export function summarizeNumber(c: Column): NumSummary {
  const nums = c.values.filter((v): v is number => typeof v === "number");
  const n = nums.length;
  const s = sortedCopy(nums);
  const m = mean(nums);
  let m2 = 0, m3 = 0, m4 = 0;
  for (const v of nums) {
    const d = v - m;
    m2 += d * d;
    m3 += d * d * d;
    m4 += d * d * d * d;
  }
  m2 /= n; m3 /= n; m4 /= n;
  return {
    name: c.name, n, missing: c.values.length - n, mean: m, sd: sd(nums),
    min: s[0], q1: quantileSorted(s, 0.25), median: quantileSorted(s, 0.5), q3: quantileSorted(s, 0.75), max: s[n - 1],
    skew: m2 > 0 ? m3 / Math.pow(m2, 1.5) : NaN, kurt: m2 > 0 ? m4 / (m2 * m2) - 3 : NaN,
  };
}

export function summarizeText(c: Column, top = 5): TextSummary {
  const counts = new Map<string, number>();
  let n = 0;
  for (const v of c.values) {
    if (v === null) continue;
    n++;
    const k = String(v);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top);
  return { name: c.name, n, missing: c.values.length - n, unique: counts.size, top: ranked.map(([value, count]) => ({ value, count })) };
}

/* -------------------------------------------------------------- Correlation */

export function ranks(a: number[]): number[] {
  const idx = a.map((_, i) => i).sort((i, j) => a[i] - a[j]);
  const r = new Array<number>(a.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && a[idx[j + 1]] === a[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]] = avg;
    i = j + 1;
  }
  return r;
}

export function pearson(x: number[], y: number[]): number {
  const n = x.length;
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
}

export type CorrMethod = "pearson" | "spearman";

export function correlationMatrix(ds: Dataset, names: string[], method: CorrMethod): { r: number[][]; n: number[][] } | string {
  const bad = requireNumeric(ds, names);
  if (bad) return bad;
  if (names.length < 2) return "Choose at least two numeric columns.";
  const r = names.map(() => new Array<number>(names.length).fill(NaN));
  const nn = names.map(() => new Array<number>(names.length).fill(0));
  for (let a = 0; a < names.length; a++) {
    for (let b = a; b < names.length; b++) {
      const idx = completeRows(ds, [names[a], names[b]]);
      const [x, y] = numMatrix(ds, [names[a], names[b]], idx);
      const v = a === b ? 1 : idx.length < 3 ? NaN : method === "pearson" ? pearson(x, y) : pearson(ranks(x), ranks(y));
      r[a][b] = r[b][a] = v;
      nn[a][b] = nn[b][a] = idx.length;
    }
  }
  return { r, n: nn };
}

export interface CorrTest { n: number; r: number; t: number; df: number; p: number; lo: number; hi: number }

export function correlationTest(x: number[], y: number[], method: CorrMethod, conf = 0.95): CorrTest | string {
  const n = x.length;
  if (n < 4) return "Need at least 4 complete pairs.";
  const r = method === "pearson" ? pearson(x, y) : pearson(ranks(x), ranks(y));
  if (!Number.isFinite(r)) return "One of the columns has no spread, so the correlation is undefined.";
  const df = n - 2;
  const t = Math.abs(r) === 1 ? Infinity : (r * Math.sqrt(df)) / Math.sqrt(1 - r * r);
  const p = Math.abs(r) === 1 ? 0 : tTwoTail(t, df);
  const z = Math.atanh(Math.max(-0.999999999, Math.min(0.999999999, r)));
  const se = 1 / Math.sqrt(n - 3);
  const q = normQuantile(1 - (1 - conf) / 2);
  return { n, r, t, df, p, lo: Math.tanh(z - q * se), hi: Math.tanh(z + q * se) };
}

/** Simple straight-line fit y = a + b x, for chart overlays. */
export function simpleFit(x: number[], y: number[]): { a: number; b: number; r2: number } | null {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  if (!(sxx > 0)) return null;
  const b = sxy / sxx;
  return { a: my - b * mx, b, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : NaN };
}

/* --------------------------------------------------------- Linear regression */

export interface CoefRow { name: string; coef: number; se: number; stat: number; p: number; lo: number; hi: number }

export interface OlsResult {
  n: number; k: number; rows: CoefRow[];
  r2: number; adjR2: number; fStat: number; fP: number; dfModel: number; dfResid: number; rmse: number; sse: number; sst: number;
  fitted: number[]; resid: number[]; y: number[]; dropped: number; intercept: boolean;
}

export function ols(ds: Dataset, yName: string, xNames: string[], intercept: boolean): OlsResult | string {
  if (!xNames.length) return "Choose at least one predictor.";
  if (xNames.includes(yName)) return "The response cannot also be a predictor.";
  const bad = requireNumeric(ds, [yName, ...xNames]);
  if (bad) return bad;
  const idx = completeRows(ds, [yName, ...xNames]);
  const n = idx.length;
  const k = xNames.length;
  const p = k + (intercept ? 1 : 0);
  if (n < p + 2) return `Only ${n} complete rows for ${p} coefficients. Need at least ${p + 2}.`;
  const [y, ...xs] = numMatrix(ds, [yName, ...xNames], idx);
  const cols = intercept ? [new Array<number>(n).fill(1), ...xs] : xs;
  const labels = intercept ? ["(intercept)", ...xNames] : xNames;
  const fit = leastSquares(cols, y);
  if ("collinear" in fit) return `"${labels[fit.collinear]}" is a perfect combination of the other predictors (or has no spread). Remove one of them.`;
  const fitted = new Array<number>(n);
  const resid = new Array<number>(n);
  let sse = 0;
  for (let i = 0; i < n; i++) {
    let f = 0;
    for (let j = 0; j < p; j++) f += fit.beta[j] * cols[j][i];
    fitted[i] = f;
    resid[i] = y[i] - f;
    sse += resid[i] * resid[i];
  }
  const my = mean(y);
  const sst = intercept ? sum(y.map((v) => (v - my) ** 2)) : sum(y.map((v) => v * v));
  const dfResid = n - p;
  const dfModel = k;
  const mse = sse / dfResid;
  const tq = tQuantile(0.975, dfResid);
  const rows: CoefRow[] = labels.map((name, j) => {
    const se = Math.sqrt(mse * fit.inv[j][j]);
    const t = fit.beta[j] / se;
    return { name, coef: fit.beta[j], se, stat: t, p: tTwoTail(t, dfResid), lo: fit.beta[j] - tq * se, hi: fit.beta[j] + tq * se };
  });
  const r2 = sst > 0 ? 1 - sse / sst : NaN;
  const dfTotal = intercept ? n - 1 : n;
  const fStat = sst > sse ? (sst - sse) / dfModel / mse : 0;
  return {
    n, k, rows, r2, adjR2: 1 - ((1 - r2) * dfTotal) / dfResid, fStat, fP: fPValue(fStat, dfModel, dfResid),
    dfModel, dfResid, rmse: Math.sqrt(mse), sse, sst, fitted, resid, y, dropped: ds.rows - n, intercept,
  };
}

/* ------------------------------------------------------ Logistic regression */

export interface LogitFit { beta: number[]; inv: number[][]; logLik: number; iterations: number; converged: boolean; separation: boolean; prob: number[] }

/** Maximum likelihood by iteratively reweighted least squares. `cols` should include the intercept column. */
export function fitLogistic(cols: number[][], y: number[]): LogitFit | { collinear: number } {
  const n = y.length;
  const p = cols.length;
  let beta = new Array<number>(p).fill(0);
  let inv: number[][] = [];
  let prob = new Array<number>(n).fill(0.5);
  let converged = false;
  let separation = false;
  let it = 0;
  for (it = 1; it <= 50; it++) {
    const eta = new Array<number>(n).fill(0);
    for (let j = 0; j < p; j++) for (let i = 0; i < n; i++) eta[i] += beta[j] * cols[j][i];
    const w = new Array<number>(n);
    const z = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const pr = 1 / (1 + Math.exp(-eta[i]));
      prob[i] = pr;
      const wi = Math.max(pr * (1 - pr), 1e-10);
      w[i] = wi;
      z[i] = eta[i] + (y[i] - pr) / wi;
    }
    const fit = leastSquares(cols, z, w);
    if ("collinear" in fit) return fit;
    const delta = Math.max(...fit.beta.map((b, j) => Math.abs(b - beta[j])));
    beta = fit.beta;
    inv = fit.inv;
    if (beta.some((b) => Math.abs(b) > 30)) separation = true;
    if (delta < 1e-8) {
      converged = true;
      break;
    }
    if (separation && it > 25) break;
  }
  let logLik = 0;
  for (let i = 0; i < n; i++) {
    let eta = 0;
    for (let j = 0; j < p; j++) eta += beta[j] * cols[j][i];
    prob[i] = 1 / (1 + Math.exp(-eta));
    const pr = Math.min(Math.max(prob[i], 1e-12), 1 - 1e-12);
    logLik += y[i] * Math.log(pr) + (1 - y[i]) * Math.log(1 - pr);
  }
  return { beta, inv, logLik, iterations: Math.min(it, 50), converged, separation, prob };
}

export interface LogitResult {
  n: number; rows: (CoefRow & { odds: number; oddsLo: number; oddsHi: number })[]; logLik: number; nullLogLik: number; mcFadden: number;
  lrStat: number; lrP: number; accuracy: number; baseline: number; confusion: number[][]; classes: [string, string]; converged: boolean; separation: boolean; iterations: number; dropped: number;
  prob: number[]; actual: number[];
}

export function levelsOf(c: Column): string[] {
  return [...new Set(c.values.filter((v) => v !== null).map(String))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** `positive` names the level coded 1; it must be one of the two levels of the response. */
export function logistic(ds: Dataset, yName: string, xNames: string[], positive: string): LogitResult | string {
  if (!xNames.length) return "Choose at least one predictor.";
  if (xNames.includes(yName)) return "The response cannot also be a predictor.";
  const yc = getCol(ds, yName);
  if (!yc) return `Column "${yName}" was not found.`;
  const bad = requireNumeric(ds, xNames);
  if (bad) return bad;
  const levels = levelsOf(yc);
  if (levels.length !== 2) return `The response must have exactly two values; "${yName}" has ${levels.length}.`;
  if (!levels.includes(positive)) return "Choose which value counts as the event (1).";
  const idx = completeRows(ds, [yName, ...xNames]);
  const n = idx.length;
  const p = xNames.length + 1;
  if (n < p * 5) return `Only ${n} complete rows for ${p} coefficients. Logistic regression needs at least about 5 rows per coefficient.`;
  const y = idx.map((i) => (String(yc.values[i]) === positive ? 1 : 0));
  const events = sum(y);
  if (events === 0 || events === n) return "The response has only one value among the complete rows.";
  const xs = numMatrix(ds, xNames, idx);
  const cols = [new Array<number>(n).fill(1), ...xs];
  const fit = fitLogistic(cols, y);
  if ("collinear" in fit) return `"${["(intercept)", ...xNames][fit.collinear]}" is a perfect combination of the other predictors. Remove one of them.`;
  const labels = ["(intercept)", ...xNames];
  const q = normQuantile(0.975);
  const rows = labels.map((name, j) => {
    const se = Math.sqrt(fit.inv[j][j]);
    const z = fit.beta[j] / se;
    const lo = fit.beta[j] - q * se, hi = fit.beta[j] + q * se;
    return { name, coef: fit.beta[j], se, stat: z, p: normTwoTail(z), lo, hi, odds: Math.exp(fit.beta[j]), oddsLo: Math.exp(lo), oddsHi: Math.exp(hi) };
  });
  const nullLogLik = events * Math.log(events / n) + (n - events) * Math.log((n - events) / n);
  const lrStat = 2 * (fit.logLik - nullLogLik);
  const confusion = [[0, 0], [0, 0]];
  for (let i = 0; i < n; i++) confusion[y[i]][fit.prob[i] >= 0.5 ? 1 : 0]++;
  const other = levels.find((l) => l !== positive) as string;
  return {
    n, rows, logLik: fit.logLik, nullLogLik, mcFadden: 1 - fit.logLik / nullLogLik, lrStat, lrP: chi2Sf(lrStat, xNames.length),
    accuracy: (confusion[0][0] + confusion[1][1]) / n, baseline: Math.max(events, n - events) / n, confusion, classes: [other, positive],
    converged: fit.converged, separation: fit.separation, iterations: fit.iterations, dropped: ds.rows - n, prob: fit.prob, actual: y,
  };
}
