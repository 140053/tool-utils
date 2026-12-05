// Hypothesis tests. Each returns a table of labelled values and a p-value. Pure TypeScript.
import { fmtNum, fmtP, mean, sd, sortedCopy, sum, variance } from "./data-core";
import { ranks } from "./data-stats";
import { chi2Sf, fPValue, normTwoTail, normCdf, tP, tQuantile, type Alt } from "./stat-dist";

export interface TestResult {
  title: string;
  /** Label / value pairs shown as a table. */
  rows: [string, string][];
  p: number;
  warnings: string[];
}

export const ALT_LABEL: Record<Alt, string> = { two: "two-sided", less: "less than", greater: "greater than" };

/** One plain-language sentence for the result. It never claims the null hypothesis is true. */
export function verdict(p: number, alpha: number): string {
  if (!Number.isFinite(p)) return "";
  return p < alpha
    ? `p = ${fmtP(p)} is below α = ${alpha}. The data are unlikely under the null hypothesis, so there is statistically significant evidence against it.`
    : `p = ${fmtP(p)} is not below α = ${alpha}. The data do not give enough evidence against the null hypothesis. That is not proof that the null hypothesis is true.`;
}

const f = (x: number) => fmtNum(x, 5);
const ci = (lo: number, hi: number) => `${f(lo)} to ${f(hi)}`;

export function oneSampleT(x: number[], mu0: number, alt: Alt, conf: number): TestResult | string {
  const n = x.length;
  if (n < 2) return "Need at least 2 values.";
  const m = mean(x), s = sd(x);
  if (!(s > 0)) return "All values are equal, so the t statistic is undefined.";
  const se = s / Math.sqrt(n), df = n - 1, t = (m - mu0) / se;
  const q = tQuantile(1 - (1 - conf) / 2, df);
  return {
    title: "One-sample t-test",
    p: tP(t, df, alt),
    warnings: n < 30 ? ["With fewer than 30 values, the test assumes the data are roughly normal."] : [],
    rows: [
      ["Null hypothesis", `mean = ${f(mu0)}`], ["Alternative", ALT_LABEL[alt]], ["n", String(n)], ["Sample mean", f(m)], ["Sample SD", f(s)],
      ["t", f(t)], ["df", String(df)], [`${Math.round(conf * 100)}% CI for the mean`, ci(m - q * se, m + q * se)], ["Cohen's d", f((m - mu0) / s)],
    ],
  };
}

export function twoSampleT(a: number[], b: number[], alt: Alt, conf: number, pooled: boolean, nameA = "Group 1", nameB = "Group 2"): TestResult | string {
  if (a.length < 2 || b.length < 2) return "Each group needs at least 2 values.";
  const m1 = mean(a), m2 = mean(b), v1 = variance(a), v2 = variance(b);
  const n1 = a.length, n2 = b.length;
  let se: number, df: number;
  if (pooled) {
    const sp2 = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2);
    se = Math.sqrt(sp2 * (1 / n1 + 1 / n2));
    df = n1 + n2 - 2;
  } else {
    se = Math.sqrt(v1 / n1 + v2 / n2);
    df = (v1 / n1 + v2 / n2) ** 2 / ((v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1));
  }
  if (!(se > 0)) return "Both groups have no spread, so the t statistic is undefined.";
  const diff = m1 - m2, t = diff / se;
  const q = tQuantile(1 - (1 - conf) / 2, df);
  const sp = Math.sqrt(((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2));
  const warnings: string[] = [];
  if (pooled && Math.max(v1, v2) / Math.min(v1, v2) > 4) warnings.push("The group variances differ by more than 4 times. Use the Welch test (untick pooled).");
  if (Math.min(n1, n2) < 30) warnings.push("With fewer than 30 values in a group, the test assumes roughly normal data.");
  return {
    title: pooled ? "Two-sample t-test (pooled variance)" : "Welch two-sample t-test",
    p: tP(t, df, alt), warnings,
    rows: [
      ["Null hypothesis", `mean(${nameA}) = mean(${nameB})`], ["Alternative", `mean(${nameA}) ${ALT_LABEL[alt]} mean(${nameB})`],
      [`n, mean, SD: ${nameA}`, `${n1}, ${f(m1)}, ${f(Math.sqrt(v1))}`], [`n, mean, SD: ${nameB}`, `${n2}, ${f(m2)}, ${f(Math.sqrt(v2))}`],
      ["Difference in means", f(diff)], ["t", f(t)], ["df", f(df)], [`${Math.round(conf * 100)}% CI for the difference`, ci(diff - q * se, diff + q * se)], ["Cohen's d", f(diff / sp)],
    ],
  };
}

export function pairedT(a: number[], b: number[], alt: Alt, conf: number): TestResult | string {
  const d = a.map((v, i) => v - b[i]);
  const r = oneSampleT(d, 0, alt, conf);
  if (typeof r === "string") return r.replace("All values are equal", "All differences are equal");
  r.title = "Paired t-test";
  r.rows[0] = ["Null hypothesis", "mean difference = 0"];
  r.rows[3] = ["Mean difference", f(mean(d))];
  r.rows[4] = ["SD of differences", f(sd(d))];
  r.rows[2] = ["Pairs", String(d.length)];
  return r;
}

export interface GroupData { label: string; values: number[] }

export function anovaOneWay(groups: GroupData[]): TestResult | string {
  const g = groups.filter((x) => x.values.length > 0);
  if (g.length < 2) return "Need at least two groups with data.";
  const N = sum(g.map((x) => x.values.length));
  if (N - g.length < 1) return "Every group has one value, so there is no within-group variation.";
  const all = g.flatMap((x) => x.values);
  const gm = mean(all);
  const ssb = sum(g.map((x) => x.values.length * (mean(x.values) - gm) ** 2));
  const ssw = sum(g.map((x) => sum(x.values.map((v) => (v - mean(x.values)) ** 2))));
  const dfb = g.length - 1, dfw = N - g.length;
  if (!(ssw > 0)) return "There is no variation within the groups, so F is undefined.";
  const F = ssb / dfb / (ssw / dfw);
  const sds = g.filter((x) => x.values.length > 1).map((x) => sd(x.values));
  const warnings: string[] = [];
  if (sds.length > 1 && Math.max(...sds) / Math.min(...sds) > 2) warnings.push("The largest group SD is more than twice the smallest. Consider the Kruskal–Wallis test.");
  return {
    title: "One-way ANOVA",
    p: fPValue(F, dfb, dfw), warnings,
    rows: [
      ["Null hypothesis", "all group means are equal"], ["Groups", String(g.length)], ["N", String(N)],
      ["Between groups: SS, df, MS", `${f(ssb)}, ${dfb}, ${f(ssb / dfb)}`], ["Within groups: SS, df, MS", `${f(ssw)}, ${dfw}, ${f(ssw / dfw)}`],
      ["F", f(F)], ["Eta squared (effect size)", f(ssb / (ssb + ssw))],
      ...g.map((x) => [`${x.label}: n, mean, SD`, `${x.values.length}, ${f(mean(x.values))}, ${x.values.length > 1 ? f(sd(x.values)) : "—"}`] as [string, string]),
    ],
  };
}

export function kruskalWallis(groups: GroupData[]): TestResult | string {
  const g = groups.filter((x) => x.values.length > 0);
  if (g.length < 2) return "Need at least two groups with data.";
  const all = g.flatMap((x) => x.values);
  const N = all.length;
  const r = ranks(all);
  let pos = 0, H = 0;
  for (const x of g) {
    const rs = sum(r.slice(pos, pos + x.values.length));
    H += (rs * rs) / x.values.length;
    pos += x.values.length;
  }
  H = (12 / (N * (N + 1))) * H - 3 * (N + 1);
  const ties = tieTerm(all);
  const C = 1 - ties / (N ** 3 - N);
  if (!(C > 0)) return "All values are equal, so the statistic is undefined.";
  H /= C;
  const df = g.length - 1;
  return {
    title: "Kruskal–Wallis test",
    p: chi2Sf(H, df),
    warnings: g.some((x) => x.values.length < 5) ? ["Some groups have fewer than 5 values; the chi-square approximation is rough."] : [],
    rows: [
      ["Null hypothesis", "the groups have the same distribution"], ["Groups", String(g.length)], ["N", String(N)], ["H (tie-corrected)", f(H)], ["df", String(df)],
      ...g.map((x) => [`${x.label}: n, median`, `${x.values.length}, ${f(medianOf(x.values))}`] as [string, string]),
    ],
  };
}

function medianOf(a: number[]) {
  const s = sortedCopy(a);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Σ(t³ − t) over groups of tied values. */
function tieTerm(a: number[]): number {
  const s = sortedCopy(a);
  let t = 0;
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[i]) j++;
    const c = j - i + 1;
    t += c ** 3 - c;
    i = j + 1;
  }
  return t;
}

export function mannWhitney(a: number[], b: number[], alt: Alt, nameA = "Group 1", nameB = "Group 2"): TestResult | string {
  const n1 = a.length, n2 = b.length;
  if (n1 < 2 || n2 < 2) return "Each group needs at least 2 values.";
  const all = [...a, ...b];
  const r = ranks(all);
  const R1 = sum(r.slice(0, n1));
  const U1 = R1 - (n1 * (n1 + 1)) / 2;
  const N = n1 + n2;
  const mu = (n1 * n2) / 2;
  const varU = ((n1 * n2) / 12) * (N + 1 - tieTerm(all) / (N * (N - 1)));
  if (!(varU > 0)) return "All values are equal, so the statistic is undefined.";
  const diff = U1 - mu;
  const adj = alt === "two" ? Math.sign(diff) * Math.max(Math.abs(diff) - 0.5, 0) : alt === "greater" ? diff - 0.5 : diff + 0.5;
  const z = adj / Math.sqrt(varU);
  const p = alt === "two" ? normTwoTail(z) : alt === "greater" ? 1 - normCdf(z) : normCdf(z);
  return {
    title: "Mann–Whitney U test",
    p, warnings: Math.min(n1, n2) < 8 ? ["With fewer than 8 values in a group, the normal approximation is rough."] : [],
    rows: [
      ["Null hypothesis", `${nameA} and ${nameB} have the same distribution`], ["Alternative", alt === "two" ? `${nameA} values tend to differ from ${nameB} values` : `${nameA} values tend to be ${ALT_LABEL[alt]} ${nameB} values`],
      [`n, median: ${nameA}`, `${n1}, ${f(medianOf(a))}`], [`n, median: ${nameB}`, `${n2}, ${f(medianOf(b))}`],
      ["U", f(U1)], ["z (continuity-corrected)", f(z)], ["Rank-biserial correlation", f((2 * U1) / (n1 * n2) - 1)],
    ],
  };
}

export interface ChiResult extends TestResult { levelsA: string[]; levelsB: string[]; observed: number[][] }

export function chiSquare(a: string[], b: string[]): ChiResult | string {
  const la = [...new Set(a)].sort(), lb = [...new Set(b)].sort();
  if (la.length < 2 || lb.length < 2) return "Each column needs at least two different values.";
  if (la.length > 30 || lb.length > 30) return "A column has more than 30 distinct values. Group the rare values first.";
  const obs = la.map(() => lb.map(() => 0));
  const ia = new Map(la.map((v, i) => [v, i]));
  const ib = new Map(lb.map((v, i) => [v, i]));
  for (let i = 0; i < a.length; i++) obs[ia.get(a[i])!][ib.get(b[i])!]++;
  const rowT = obs.map(sum), colT = lb.map((_, j) => sum(obs.map((r) => r[j]))), N = sum(rowT);
  let chi = 0, small = 0;
  for (let i = 0; i < la.length; i++) {
    for (let j = 0; j < lb.length; j++) {
      const e = (rowT[i] * colT[j]) / N;
      chi += (obs[i][j] - e) ** 2 / e;
      if (e < 5) small++;
    }
  }
  const df = (la.length - 1) * (lb.length - 1);
  const cells = la.length * lb.length;
  return {
    title: "Chi-square test of independence",
    p: chi2Sf(chi, df), levelsA: la, levelsB: lb, observed: obs,
    warnings: small ? [`${small} of ${cells} cells have an expected count below 5 (${Math.round((100 * small) / cells)}%). The chi-square approximation may be unreliable; merge rare categories.`] : [],
    rows: [
      ["Null hypothesis", "the two variables are independent"], ["N", String(N)], ["Chi-square", f(chi)], ["df", String(df)],
      ["Cramér's V (effect size)", f(Math.sqrt(chi / (N * (Math.min(la.length, lb.length) - 1))))],
    ],
  };
}

export function jarqueBera(x: number[]): TestResult | string {
  const n = x.length;
  if (n < 8) return "Need at least 8 values.";
  const m = mean(x);
  let m2 = 0, m3 = 0, m4 = 0;
  for (const v of x) {
    const d = v - m;
    m2 += d * d; m3 += d ** 3; m4 += d ** 4;
  }
  m2 /= n; m3 /= n; m4 /= n;
  if (!(m2 > 0)) return "All values are equal.";
  const S = m3 / m2 ** 1.5, K = m4 / (m2 * m2);
  const JB = (n / 6) * (S * S + ((K - 3) * (K - 3)) / 4);
  return {
    title: "Jarque–Bera normality test",
    p: chi2Sf(JB, 2),
    warnings: n < 100 ? ["The test is approximate below about 100 values."] : [],
    rows: [["Null hypothesis", "the values come from a normal distribution"], ["n", String(n)], ["Skewness", f(S)], ["Excess kurtosis", f(K - 3)], ["JB statistic", f(JB)], ["df", "2"]],
  };
}
