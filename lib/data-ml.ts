// Machine learning: k-means, PCA, and train/test evaluation of linear, logistic, k-NN and decision-tree models.
// Pure TypeScript. Random steps use a seed so a run can be repeated.
import {
  LIMITS, completeRows, fmtNum, getCol, mean, mulberry32, numMatrix, requireNumeric, sd, shuffled, sum,
  type Dataset,
} from "./data-core";
import { fitLogistic, levelsOf } from "./data-stats";
import { leastSquares, symmetricEigen } from "./linalg";

/* ----------------------------------------------------------------- helpers */

function rowMajor(cols: number[][]): Float64Array {
  const p = cols.length;
  const n = cols[0].length;
  const X = new Float64Array(n * p);
  for (let j = 0; j < p; j++) for (let i = 0; i < n; i++) X[i * p + j] = cols[j][i];
  return X;
}

function colMeansSds(cols: number[][]): { m: number[]; s: number[] } {
  const m = cols.map(mean);
  const s = cols.map((c) => {
    const v = sd(c);
    return v > 0 ? v : 1;
  });
  return { m, s };
}

/* ----------------------------------------------------------------- k-means */

function sqDist(X: Float64Array, i: number, C: Float64Array, c: number, p: number): number {
  let d = 0;
  for (let j = 0; j < p; j++) {
    const t = X[i * p + j] - C[c * p + j];
    d += t * t;
  }
  return d;
}

function kmeansRun(X: Float64Array, n: number, p: number, k: number, rng: () => number, maxIter: number) {
  let C = new Float64Array(k * p);
  const first = Math.floor(rng() * n);
  for (let j = 0; j < p; j++) C[j] = X[first * p + j];
  const d2 = new Float64Array(n).fill(Infinity);
  for (let c = 1; c < k; c++) {
    let total = 0;
    for (let i = 0; i < n; i++) {
      const d = sqDist(X, i, C, c - 1, p);
      if (d < d2[i]) d2[i] = d;
      total += d2[i];
    }
    let r = rng() * total;
    let pick = n - 1;
    for (let i = 0; i < n; i++) {
      r -= d2[i];
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    for (let j = 0; j < p; j++) C[c * p + j] = X[pick * p + j];
  }
  const labels = new Int32Array(n).fill(-1);
  let iterations = 0;
  for (let it = 0; it < maxIter; it++) {
    iterations = it + 1;
    let changed = false;
    const sums = new Float64Array(k * p);
    const counts = new Int32Array(k);
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bd = Infinity;
      for (let c = 0; c < k; c++) {
        const d = sqDist(X, i, C, c, p);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      if (labels[i] !== best) {
        labels[i] = best;
        changed = true;
      }
      counts[best]++;
      for (let j = 0; j < p; j++) sums[best * p + j] += X[i * p + j];
    }
    if (!changed) break;
    const prev = C;
    C = new Float64Array(k * p);
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        // empty cluster: restart it at the point farthest from its own centre
        let far = 0;
        let fd = -1;
        for (let i = 0; i < n; i++) {
          const d = sqDist(X, i, prev, labels[i], p);
          if (d > fd) {
            fd = d;
            far = i;
          }
        }
        for (let j = 0; j < p; j++) C[c * p + j] = X[far * p + j];
      } else for (let j = 0; j < p; j++) C[c * p + j] = sums[c * p + j] / counts[c];
    }
  }
  // centres from the final labels, then within-cluster sum of squares
  const sums = new Float64Array(k * p);
  const counts = new Int32Array(k);
  for (let i = 0; i < n; i++) {
    counts[labels[i]]++;
    for (let j = 0; j < p; j++) sums[labels[i] * p + j] += X[i * p + j];
  }
  const centers = new Float64Array(k * p);
  for (let c = 0; c < k; c++) for (let j = 0; j < p; j++) centers[c * p + j] = counts[c] ? sums[c * p + j] / counts[c] : C[c * p + j];
  let wcss = 0;
  for (let i = 0; i < n; i++) wcss += sqDist(X, i, centers, labels[i], p);
  return { labels, centers, counts, wcss, iterations };
}

function silhouette(X: Float64Array, labels: Int32Array, n: number, p: number, k: number, rng: () => number): number | null {
  if (k < 2) return null;
  const m = Math.min(n, 1200);
  const pick = m === n ? Array.from({ length: n }, (_, i) => i) : shuffled(n, rng).slice(0, m);
  let total = 0;
  let used = 0;
  for (const i of pick) {
    const sumD = new Float64Array(k);
    const cnt = new Int32Array(k);
    for (const j of pick) {
      if (j === i) continue;
      let d = 0;
      for (let q = 0; q < p; q++) {
        const t = X[i * p + q] - X[j * p + q];
        d += t * t;
      }
      sumD[labels[j]] += Math.sqrt(d);
      cnt[labels[j]]++;
    }
    const own = labels[i];
    if (cnt[own] === 0) continue;
    const a = sumD[own] / cnt[own];
    let b = Infinity;
    for (let c = 0; c < k; c++) if (c !== own && cnt[c] > 0) b = Math.min(b, sumD[c] / cnt[c]);
    if (!Number.isFinite(b)) continue;
    total += (b - a) / Math.max(a, b);
    used++;
  }
  return used ? total / used : null;
}

export interface KMeansResult {
  names: string[]; k: number; idx: number[]; labels: number[]; centers: number[][]; sizes: number[];
  wcss: number; tss: number; silhouette: number | null; iterations: number; standardized: boolean; runs: number;
}

function prepare(ds: Dataset, names: string[], standardize: boolean) {
  const idx = completeRows(ds, names);
  const cols = numMatrix(ds, names, idx);
  const { m, s } = colMeansSds(cols);
  const scaled = standardize ? cols.map((c, j) => c.map((v) => (v - m[j]) / s[j])) : cols;
  return { idx, cols, scaled, m, s };
}

export function kmeans(ds: Dataset, names: string[], k: number, standardize: boolean, seed: number): KMeansResult | string {
  const bad = requireNumeric(ds, names);
  if (bad) return bad;
  if (!names.length) return "Choose at least one numeric column.";
  if (!Number.isInteger(k) || k < 2 || k > 12) return "Choose between 2 and 12 clusters.";
  const { idx, scaled, m, s } = prepare(ds, names, standardize);
  const n = idx.length;
  const p = names.length;
  if (n < k * 3) return `Only ${n} complete rows for ${k} clusters.`;
  const X = rowMajor(scaled);
  const rng = mulberry32(seed);
  const runs = Math.max(1, Math.min(5, Math.floor(2e8 / (n * k * p * 30))));
  let best: ReturnType<typeof kmeansRun> | null = null;
  for (let r = 0; r < runs; r++) {
    const res = kmeansRun(X, n, p, k, rng, n > 100000 ? 50 : 100);
    if (!best || res.wcss < best.wcss) best = res;
  }
  const b = best!;
  const mu = scaled.map(mean);
  let tss = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < p; j++) tss += (X[i * p + j] - mu[j]) ** 2;
  const centers = Array.from({ length: k }, (_, c) =>
    Array.from({ length: p }, (_, j) => (standardize ? b.centers[c * p + j] * s[j] + m[j] : b.centers[c * p + j])),
  );
  return {
    names, k, idx, labels: Array.from(b.labels), centers, sizes: Array.from(b.counts), wcss: b.wcss, tss,
    silhouette: silhouette(X, b.labels, n, p, k, rng), iterations: b.iterations, standardized: standardize, runs,
  };
}

export interface ElbowRow { k: number; wcss: number; silhouette: number | null }

export function elbow(ds: Dataset, names: string[], kmax: number, standardize: boolean, seed: number): ElbowRow[] | string {
  const bad = requireNumeric(ds, names);
  if (bad) return bad;
  if (!names.length) return "Choose at least one numeric column.";
  const { idx, scaled } = prepare(ds, names, standardize);
  let n = idx.length;
  if (n < kmax * 3) return `Only ${n} complete rows.`;
  const rng = mulberry32(seed);
  let cols = scaled;
  if (n > 20000) {
    const pick = shuffled(n, rng).slice(0, 20000);
    cols = scaled.map((c) => pick.map((i) => c[i]));
    n = 20000;
  }
  const X = rowMajor(cols);
  const p = names.length;
  const out: ElbowRow[] = [];
  for (let k = 1; k <= kmax; k++) {
    let best: ReturnType<typeof kmeansRun> | null = null;
    for (let r = 0; r < 3; r++) {
      const res = kmeansRun(X, n, p, k, rng, 60);
      if (!best || res.wcss < best.wcss) best = res;
    }
    out.push({ k, wcss: best!.wcss, silhouette: silhouette(X, best!.labels, n, p, k, rng) });
  }
  return out;
}

/* --------------------------------------------------------------------- PCA */

export interface PcaResult {
  names: string[]; standardized: boolean; n: number; idx: number[];
  eigenvalues: number[]; ratio: number[]; cumulative: number[]; loadings: number[][]; scores: number[][];
}

export function pca(ds: Dataset, names: string[], standardize: boolean, nScores = 3): PcaResult | string {
  const bad = requireNumeric(ds, names);
  if (bad) return bad;
  const p = names.length;
  if (p < 2) return "Choose at least two numeric columns.";
  const { idx, scaled } = prepare(ds, names, standardize);
  const n = idx.length;
  if (n < p + 1) return `Only ${n} complete rows for ${p} columns.`;
  const mu = scaled.map(mean);
  const Z = scaled.map((c, j) => c.map((v) => v - mu[j]));
  const cov = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  for (let a = 0; a < p; a++) {
    for (let b = a; b < p; b++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += Z[a][i] * Z[b][i];
      cov[a][b] = cov[b][a] = s / (n - 1);
    }
  }
  if (cov.some((row, i) => !(row[i] > 0))) return "A chosen column has no spread (all values equal).";
  const { values, vectors } = symmetricEigen(cov);
  for (const v of vectors) {
    let big = 0;
    for (let j = 1; j < p; j++) if (Math.abs(v[j]) > Math.abs(v[big])) big = j;
    if (v[big] < 0) for (let j = 0; j < p; j++) v[j] = -v[j];
  }
  const total = sum(values.map((v) => Math.max(v, 0)));
  const ratio = values.map((v) => Math.max(v, 0) / total);
  let run = 0;
  const cumulative = ratio.map((r) => (run += r));
  const m = Math.min(nScores, p);
  const scores = Array.from({ length: m }, (_, c) => Array.from({ length: n }, (_, i) => sum(Z.map((col, j) => col[i] * vectors[c][j]))));
  return { names, standardized: standardize, n, idx, eigenvalues: values, ratio, cumulative, loadings: vectors, scores };
}

/* ------------------------------------------------------------ decision tree */

interface TNode {
  n: number; value: number; counts?: number[]; feat: number; thr: number; left?: TNode; right?: TNode; imp: number;
}

function gini(counts: number[], total: number): number {
  if (!total) return 0;
  let s = 0;
  for (const c of counts) s += (c / total) ** 2;
  return 1 - s;
}

function growTree(cols: number[][], y: number[], classes: number, maxDepth: number, minLeaf: number, importance: number[]): TNode {
  const task = classes > 0 ? "classification" : "regression";
  const p = cols.length;
  const grow = (ids: number[], depth: number): TNode => {
    const m = ids.length;
    let node: TNode;
    if (task === "classification") {
      const counts = new Array<number>(classes).fill(0);
      for (const i of ids) counts[y[i]]++;
      node = { n: m, value: counts.indexOf(Math.max(...counts)), counts, feat: -1, thr: 0, imp: gini(counts, m) };
    } else {
      let s = 0, ss = 0;
      for (const i of ids) { s += y[i]; ss += y[i] * y[i]; }
      node = { n: m, value: s / m, feat: -1, thr: 0, imp: Math.max(ss / m - (s / m) ** 2, 0) };
    }
    if (depth >= maxDepth || m < 2 * minLeaf || node.imp <= 1e-12) return node;
    let bestScore = node.imp - 1e-12;
    let bestF = -1;
    let bestT = 0;
    for (let f = 0; f < p; f++) {
      const x = cols[f];
      const order = ids.slice().sort((a, b) => x[a] - x[b]);
      if (task === "classification") {
        const lc = new Array<number>(classes).fill(0);
        const rc = node.counts!.slice();
        for (let i = 0; i < m - 1; i++) {
          const c = y[order[i]];
          lc[c]++;
          rc[c]--;
          if (x[order[i]] === x[order[i + 1]]) continue;
          const nl = i + 1, nr = m - nl;
          if (nl < minLeaf || nr < minLeaf) continue;
          const score = (nl * gini(lc, nl) + nr * gini(rc, nr)) / m;
          if (score < bestScore) {
            bestScore = score;
            bestF = f;
            bestT = (x[order[i]] + x[order[i + 1]]) / 2;
          }
        }
      } else {
        let tot = 0, totSq = 0;
        for (const i of ids) { tot += y[i]; totSq += y[i] * y[i]; }
        let sl = 0, ssl = 0;
        for (let i = 0; i < m - 1; i++) {
          const v = y[order[i]];
          sl += v;
          ssl += v * v;
          if (x[order[i]] === x[order[i + 1]]) continue;
          const nl = i + 1, nr = m - nl;
          if (nl < minLeaf || nr < minLeaf) continue;
          const sr = tot - sl, ssr = totSq - ssl;
          const score = (ssl - (sl * sl) / nl + (ssr - (sr * sr) / nr)) / m;
          if (score < bestScore) {
            bestScore = score;
            bestF = f;
            bestT = (x[order[i]] + x[order[i + 1]]) / 2;
          }
        }
      }
    }
    if (bestF < 0) return node;
    importance[bestF] += m * (node.imp - bestScore);
    const left: number[] = [], right: number[] = [];
    for (const i of ids) (cols[bestF][i] <= bestT ? left : right).push(i);
    node.feat = bestF;
    node.thr = bestT;
    node.left = grow(left, depth + 1);
    node.right = grow(right, depth + 1);
    return node;
  };
  return grow(Array.from({ length: y.length }, (_, i) => i), 0);
}

function treePredict(node: TNode, row: number[]): number {
  let t = node;
  while (t.left && t.right) t = row[t.feat] <= t.thr ? t.left : t.right;
  return t.value;
}

function treeText(node: TNode, names: string[], classLabels: string[] | null, maxLines = 70): string[] {
  const lines: string[] = [];
  const walk = (t: TNode, pad: string) => {
    if (lines.length >= maxLines) return;
    if (!t.left || !t.right) {
      const pure = t.counts ? ` (n = ${t.n}, ${Math.round((100 * t.counts[t.value]) / t.n)}% of them)` : ` (n = ${t.n})`;
      lines.push(`${pad}→ ${classLabels ? classLabels[t.value] : fmtNum(t.value)}${pure}`);
      return;
    }
    lines.push(`${pad}if ${names[t.feat]} ≤ ${fmtNum(t.thr)}:`);
    walk(t.left, pad + "    ");
    lines.push(`${pad}else:`);
    walk(t.right, pad + "    ");
  };
  walk(node, "");
  if (lines.length >= maxLines) lines.push("… (rule list shortened; lower the depth to see all of it)");
  return lines;
}

/* -------------------------------------------------- supervised evaluation */

export type ModelKind = "linear" | "logistic" | "knn" | "tree";
export type Task = "regression" | "classification";

export interface EvalOptions { kind: ModelKind; task: Task; testFrac: number; seed: number; k: number; depth: number; minLeaf: number; positive?: string }

export interface EvalResult {
  title: string; task: Task; used: number; nTrain: number; nTest: number;
  metrics: [string, string][];
  confusion?: { labels: string[]; matrix: number[][] };
  perClass?: { label: string; precision: number; recall: number; f1: number; support: number }[];
  importance?: { name: string; value: number }[];
  coefs?: [string, string][];
  tree?: string[];
  actual: number[]; predicted: number[];
  notes: string[];
}

export const MODEL_LABEL: Record<ModelKind, string> = {
  linear: "Linear regression", logistic: "Logistic regression", knn: "k-nearest neighbors", tree: "Decision tree",
};

export function evaluateModel(ds: Dataset, target: string, features: string[], o: EvalOptions): EvalResult | string {
  if (!features.length) return "Choose at least one feature.";
  if (features.includes(target)) return "The target cannot also be a feature.";
  const bad = requireNumeric(ds, features);
  if (bad) return bad;
  const tc = getCol(ds, target);
  if (!tc) return `Column "${target}" was not found.`;
  const task: Task = o.kind === "linear" ? "regression" : o.kind === "logistic" ? "classification" : o.task;
  if (task === "regression" && tc.type !== "number") return "Predicting a number needs a numeric target column.";
  const notes: string[] = [];
  const rng = mulberry32(o.seed);
  let rows = completeRows(ds, [target, ...features]);
  const complete = rows.length;
  if (complete < ds.rows) notes.push(`${(ds.rows - complete).toLocaleString("en-US")} rows with missing values were left out.`);
  const cap = o.kind === "knn" ? LIMITS.pairwiseRows : o.kind === "tree" ? LIMITS.treeRows : Infinity;
  if (rows.length > cap) {
    rows = shuffled(rows.length, rng).slice(0, cap).map((i) => rows[i]);
    notes.push(`${MODEL_LABEL[o.kind]} compares or sorts rows, so a random sample of ${cap.toLocaleString("en-US")} of ${complete.toLocaleString("en-US")} rows was used.`);
  }
  const n = rows.length;
  if (n < Math.max(30, features.length * 5)) return `Only ${n} complete rows. Need at least ${Math.max(30, features.length * 5)}.`;
  if (!(o.testFrac >= 0.1 && o.testFrac <= 0.5)) return "Keep 10% to 50% of the rows for testing.";

  // target encoding
  let classLabels: string[] | null = null;
  let yAll: number[];
  if (task === "regression") yAll = rows.map((i) => tc.values[i] as number);
  else {
    classLabels = levelsOf(tc);
    if (classLabels.length < 2) return "The target has only one value.";
    if (classLabels.length > 12) return `The target has ${classLabels.length} distinct values. Classification is limited to 12 classes; group them first.`;
    const map = new Map(classLabels.map((l, i) => [l, i]));
    yAll = rows.map((i) => map.get(String(tc.values[i]))!);
  }
  if (o.kind === "logistic" && classLabels!.length !== 2) return `Logistic regression needs a target with exactly two values; "${target}" has ${classLabels!.length}.`;

  const order = shuffled(n, rng);
  const nTest = Math.max(10, Math.round(n * o.testFrac));
  const testPos = order.slice(0, nTest);
  const trainPos = order.slice(nTest);
  if (trainPos.length < Math.max(20, features.length * 3)) return "Too few rows are left for training. Lower the test share.";
  const featCols = numMatrix(ds, features, rows);
  const Xtr = featCols.map((c) => trainPos.map((i) => c[i]));
  const Xte = featCols.map((c) => testPos.map((i) => c[i]));
  const ytr = trainPos.map((i) => yAll[i]);
  const yte = testPos.map((i) => yAll[i]);
  const res: EvalResult = {
    title: MODEL_LABEL[o.kind], task, used: n, nTrain: trainPos.length, nTest: nTest, metrics: [], actual: yte, predicted: [], notes,
  };
  let pred: number[] = [];

  if (o.kind === "linear") {
    const fit = leastSquares([new Array<number>(ytr.length).fill(1), ...Xtr], ytr);
    if ("collinear" in fit) return `"${["(intercept)", ...features][fit.collinear]}" is a perfect combination of the other features. Remove one.`;
    pred = yte.map((_, i) => fit.beta[0] + Xte.reduce((s, c, j) => s + fit.beta[j + 1] * c[i], 0));
    res.coefs = ["(intercept)", ...features].map((nm, j) => [nm, fmtNum(fit.beta[j], 5)] as [string, string]);
  } else if (o.kind === "logistic") {
    const events = ytr.reduce((s, v) => s + v, 0);
    const positive = o.positive && classLabels!.includes(o.positive) ? classLabels!.indexOf(o.positive) : 1;
    const y01 = ytr.map((v) => (v === positive ? 1 : 0));
    if (events === 0 || events === ytr.length) return "The training rows contain only one class.";
    const fit = fitLogistic([new Array<number>(ytr.length).fill(1), ...Xtr], y01);
    if ("collinear" in fit) return `"${["(intercept)", ...features][fit.collinear]}" is a perfect combination of the other features. Remove one.`;
    pred = yte.map((_, i) => {
      const eta = fit.beta[0] + Xte.reduce((s, c, j) => s + fit.beta[j + 1] * c[i], 0);
      return 1 / (1 + Math.exp(-eta)) >= 0.5 ? positive : 1 - positive;
    });
    res.coefs = ["(intercept)", ...features].map((nm, j) => [nm, `${fmtNum(fit.beta[j], 5)} (odds ratio ${fmtNum(Math.exp(fit.beta[j]), 4)})`] as [string, string]);
    res.notes.push(`Event (1) = "${classLabels![positive]}".`);
    if (fit.separation) res.notes.push("Some classes are perfectly separated by the features, so the coefficients are unstable. Predictions can still be useful.");
  } else if (o.kind === "knn") {
    const k = Math.round(o.k);
    if (!(k >= 1 && k <= 50) || k > Xtr[0].length) return "Choose k between 1 and 50.";
    const { m, s } = colMeansSds(Xtr);
    const A = rowMajor(Xtr.map((c, j) => c.map((v) => (v - m[j]) / s[j])));
    const B = rowMajor(Xte.map((c, j) => c.map((v) => (v - m[j]) / s[j])));
    const p = features.length, nt = ytr.length;
    const C = classLabels ? classLabels.length : 0;
    pred = new Array<number>(yte.length);
    const bd = new Float64Array(k);
    const bi = new Int32Array(k);
    for (let q = 0; q < yte.length; q++) {
      let cnt = 0;
      for (let t = 0; t < nt; t++) {
        let d = 0;
        for (let j = 0; j < p; j++) {
          const z = B[q * p + j] - A[t * p + j];
          d += z * z;
        }
        if (cnt < k) {
          let pos = cnt++;
          while (pos > 0 && bd[pos - 1] > d) {
            bd[pos] = bd[pos - 1];
            bi[pos] = bi[pos - 1];
            pos--;
          }
          bd[pos] = d;
          bi[pos] = t;
        } else if (d < bd[k - 1]) {
          let pos = k - 1;
          while (pos > 0 && bd[pos - 1] > d) {
            bd[pos] = bd[pos - 1];
            bi[pos] = bi[pos - 1];
            pos--;
          }
          bd[pos] = d;
          bi[pos] = t;
        }
      }
      if (C === 0) {
        let s2 = 0;
        for (let r = 0; r < k; r++) s2 += ytr[bi[r]];
        pred[q] = s2 / k;
      } else {
        const votes = new Array<number>(C).fill(0);
        const dist = new Array<number>(C).fill(0);
        for (let r = 0; r < k; r++) {
          votes[ytr[bi[r]]]++;
          dist[ytr[bi[r]]] += bd[r];
        }
        let best = 0;
        for (let c = 1; c < C; c++) if (votes[c] > votes[best] || (votes[c] === votes[best] && dist[c] < dist[best])) best = c;
        pred[q] = best;
      }
    }
    res.notes.push("Features were standardized using the training rows before distances were measured.");
  } else {
    const depth = Math.round(o.depth), leaf = Math.round(o.minLeaf);
    if (!(depth >= 1 && depth <= 12)) return "Use a depth between 1 and 12.";
    if (!(leaf >= 1)) return "Minimum rows per leaf must be at least 1.";
    const imp = new Array<number>(features.length).fill(0);
    const root = growTree(Xtr, ytr, classLabels ? classLabels.length : 0, depth, leaf, imp);
    const rowsTe = yte.map((_, i) => Xte.map((c) => c[i]));
    pred = rowsTe.map((r) => treePredict(root, r));
    const tot = sum(imp);
    res.importance = features.map((nm, j) => ({ name: nm, value: tot > 0 ? imp[j] / tot : 0 })).sort((a, b) => b.value - a.value);
    res.tree = treeText(root, features, classLabels);
  }

  res.predicted = pred;
  if (task === "regression") {
    const my = mean(ytr);
    const mt = mean(yte);
    let sse = 0, sae = 0, sst = 0, sb = 0;
    for (let i = 0; i < yte.length; i++) {
      sse += (yte[i] - pred[i]) ** 2;
      sae += Math.abs(yte[i] - pred[i]);
      sst += (yte[i] - mt) ** 2;
      sb += (yte[i] - my) ** 2;
    }
    const nt = yte.length;
    res.metrics = [
      ["Test RMSE", fmtNum(Math.sqrt(sse / nt), 5)], ["Test MAE", fmtNum(sae / nt, 5)], ["Test R²", fmtNum(sst > 0 ? 1 - sse / sst : NaN, 4)],
      ["Baseline RMSE (always predict the training mean)", fmtNum(Math.sqrt(sb / nt), 5)],
    ];
  } else {
    const C = classLabels!.length;
    const matrix = Array.from({ length: C }, () => new Array<number>(C).fill(0));
    let ok = 0;
    for (let i = 0; i < yte.length; i++) {
      matrix[yte[i]][pred[i]]++;
      if (yte[i] === pred[i]) ok++;
    }
    const counts = new Array<number>(C).fill(0);
    for (const v of ytr) counts[v]++;
    const major = counts.indexOf(Math.max(...counts));
    const perClass = classLabels!.map((label, c) => {
      const tp = matrix[c][c];
      const fp = sum(matrix.map((r) => r[c])) - tp;
      const fn = sum(matrix[c]) - tp;
      const precision = tp + fp ? tp / (tp + fp) : NaN;
      const recall = tp + fn ? tp / (tp + fn) : NaN;
      return { label, precision, recall, f1: precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0, support: tp + fn };
    });
    res.confusion = { labels: classLabels!, matrix };
    res.perClass = perClass;
    res.metrics = [
      ["Test accuracy", `${fmtNum((100 * ok) / yte.length, 4)}%`],
      [`Baseline accuracy (always predict "${classLabels![major]}")`, `${fmtNum((100 * sum(matrix.map((r) => r[major]))) / yte.length, 4)}%`],
      ["Macro F1", fmtNum(mean(perClass.map((c) => c.f1)), 3)],
    ];
  }
  return res;
}
