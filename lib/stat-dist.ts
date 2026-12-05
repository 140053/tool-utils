// Probability distributions used by the tests: normal, t, chi-square, F. Pure TypeScript.
import { fPValue, ibeta, lgamma } from "./research-stats";

function gammaPSeries(a: number, x: number): number {
  let ap = a;
  let term = 1 / a;
  let total = term;
  for (let n = 0; n < 1000; n++) {
    ap += 1;
    term *= x / ap;
    total += term;
    if (Math.abs(term) < Math.abs(total) * 1e-15) break;
  }
  return total * Math.exp(-x + a * Math.log(x) - lgamma(a));
}

function gammaQFraction(a: number, x: number): number {
  const TINY = 1e-300;
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}

/** Regularized lower incomplete gamma P(a, x). */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  return x < a + 1 ? gammaPSeries(a, x) : 1 - gammaQFraction(a, x);
}

/** Regularized upper incomplete gamma Q(a, x). */
export function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  return x < a + 1 ? 1 - gammaPSeries(a, x) : gammaQFraction(a, x);
}

/** P(|Z| > |z|) for a standard normal Z. */
export const normTwoTail = (z: number) => gammaQ(0.5, (z * z) / 2);

export function normCdf(z: number): number {
  const q = 0.5 * normTwoTail(z);
  return z >= 0 ? 1 - q : q;
}

export function normQuantile(p: number): number {
  let lo = -12;
  let hi = 12;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (normCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** P(|T| > |t|) for Student's t with df degrees of freedom. */
export const tTwoTail = (t: number, df: number) => ibeta(df / (df + t * t), df / 2, 0.5);

export function tCdf(t: number, df: number): number {
  const tail = 0.5 * tTwoTail(t, df);
  return t > 0 ? 1 - tail : tail;
}

export function tQuantile(p: number, df: number): number {
  let lo = -1e6;
  let hi = 1e6;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (tCdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** P(X > x) for chi-square with k degrees of freedom. */
export const chi2Sf = (x: number, k: number) => (x <= 0 ? 1 : gammaQ(k / 2, x / 2));

export { fPValue };

/** p-value of a t statistic for the chosen alternative. */
export type Alt = "two" | "less" | "greater";
export function tP(t: number, df: number, alt: Alt): number {
  if (alt === "two") return tTwoTail(t, df);
  return alt === "less" ? tCdf(t, df) : 1 - tCdf(t, df);
}
