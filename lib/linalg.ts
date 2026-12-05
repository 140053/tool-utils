// Small linear-algebra helpers: least squares (Gram-Schmidt QR) and a symmetric eigen solver. Pure TypeScript.

const dot = (a: Float64Array, b: Float64Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

export interface LsFit {
  beta: number[];
  /** (XᵀWX)⁻¹, used for standard errors. */
  inv: number[][];
}

/**
 * Weighted least squares. `cols[j]` is the j-th predictor column.
 * Returns `{ collinear: j }` when column j is a linear combination of the earlier ones.
 */
export function leastSquares(cols: number[][], y: number[], w?: number[]): LsFit | { collinear: number } {
  const p = cols.length;
  const n = y.length;
  const sw = w ? w.map(Math.sqrt) : null;
  const Q: Float64Array[] = [];
  const R: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  for (let j = 0; j < p; j++) {
    const v = new Float64Array(n);
    for (let i = 0; i < n; i++) v[i] = cols[j][i] * (sw ? sw[i] : 1);
    const norm0 = Math.sqrt(dot(v, v));
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < j; k++) {
        const r = dot(Q[k], v);
        R[k][j] += r;
        const q = Q[k];
        for (let i = 0; i < n; i++) v[i] -= r * q[i];
      }
    }
    const norm = Math.sqrt(dot(v, v));
    if (!(norm0 > 0) || !(norm > 1e-9 * norm0)) return { collinear: j };
    R[j][j] = norm;
    for (let i = 0; i < n; i++) v[i] /= norm;
    Q.push(v);
  }
  const yw = new Float64Array(n);
  for (let i = 0; i < n; i++) yw[i] = y[i] * (sw ? sw[i] : 1);
  const qty = Q.map((q) => dot(q, yw));
  const beta = new Array<number>(p).fill(0);
  for (let j = p - 1; j >= 0; j--) {
    let s = qty[j];
    for (let k = j + 1; k < p; k++) s -= R[j][k] * beta[k];
    beta[j] = s / R[j][j];
  }
  // R⁻¹ column by column, then (XᵀWX)⁻¹ = R⁻¹ R⁻ᵀ
  const rinv: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  for (let c = 0; c < p; c++) {
    for (let j = c; j >= 0; j--) {
      let s = j === c ? 1 : 0;
      for (let k = j + 1; k <= c; k++) s -= R[j][k] * rinv[k][c];
      rinv[j][c] = s / R[j][j];
    }
  }
  const inv: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  for (let a = 0; a < p; a++) {
    for (let b = 0; b < p; b++) {
      let s = 0;
      for (let k = Math.max(a, b); k < p; k++) s += rinv[a][k] * rinv[b][k];
      inv[a][b] = s;
    }
  }
  return { beta, inv };
}

/** Jacobi eigen decomposition of a symmetric matrix. Eigenvalues descending; `vectors[i]` belongs to `values[i]`. */
export function symmetricEigen(A: number[][]): { values: number[]; vectors: number[][] } {
  const n = A.length;
  const a = A.map((r) => r.slice());
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    let diag = 0;
    for (let i = 0; i < n; i++) {
      diag += a[i][i] * a[i][i];
      for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    }
    if (off <= 1e-24 * diag || off < 1e-300) break;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  return {
    values: order.map((i) => a[i][i]),
    vectors: order.map((i) => v.map((row) => row[i])),
  };
}
