// Pure helpers for feed formulation (Pearson square, trial-and-error ration checks).

export interface PearsonResult {
  /** parts of the low-nutrient feed and of the high-nutrient feed */
  partsLow: number; partsHigh: number; totalParts: number;
  pctLow: number; pctHigh: number;
}

/**
 * Pearson square for one nutrient and two feeds (or feed groups).
 * parts(low) = high − target, parts(high) = target − low (diagonal subtraction, ignoring sign).
 * Returns an error string when the target is not strictly between the two nutrient levels.
 */
export function pearsonSquare(low: number, high: number, target: number): PearsonResult | string {
  if (![low, high, target].every(Number.isFinite)) return "Enter all three nutrient values.";
  if (low === high) return "The two feeds need different nutrient levels.";
  const lo = Math.min(low, high), hi = Math.max(low, high);
  if (target <= lo || target >= hi) return `The target must be between ${lo} and ${hi} — otherwise these two feeds cannot reach it.`;
  const partsLow = hi - target;
  const partsHigh = target - lo;
  const totalParts = partsLow + partsHigh;
  return { partsLow, partsHigh, totalParts, pctLow: (partsLow / totalParts) * 100, pctHigh: (partsHigh / totalParts) * 100 };
}

/** Nutrient level of a blend: Σ(inclusion % × nutrient) / 100. Blank (NaN) nutrient values count as unknown. */
export function blendNutrient(inclusions: number[], nutrient: number[]): number {
  let total = 0;
  for (let i = 0; i < inclusions.length; i++) {
    const inc = inclusions[i], n = nutrient[i];
    if (!Number.isFinite(inc)) continue;
    if (!Number.isFinite(n)) {
      if (inc === 0) continue;
      return NaN; // a used ingredient is missing its value → blend unknown
    }
    total += (inc * n) / 100;
  }
  return total;
}

export type Status = "ok" | "low" | "high" | "n/a";

/** Compare a computed level to optional min / max limits. */
export function checkTarget(value: number, min: number, max: number, eps = 1e-9): Status {
  if (!Number.isFinite(value)) return "n/a";
  if (Number.isFinite(min) && value < min - eps) return "low";
  if (Number.isFinite(max) && value > max + eps) return "high";
  if (!Number.isFinite(min) && !Number.isFinite(max)) return "n/a";
  return "ok";
}

/** Scale inclusion percentages so they add up to 100. */
export function normalize(inclusions: number[]): number[] {
  const t = inclusions.reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0);
  return t > 0 ? inclusions.map((v) => (Number.isFinite(v) ? (v / t) * 100 : NaN)) : inclusions;
}

/**
 * Set ingredient `index` to `value` (0–100) and rescale the others proportionally so the total stays 100.
 * If the others are all zero/blank they share the remainder equally. Results are rounded to 2 decimals;
 * the rounding remainder is put on the largest other ingredient so the total is exactly 100.
 */
export function balanceTo100(inclusions: number[], index: number, value: number): number[] {
  const v = Math.min(100, Math.max(0, value));
  const out = inclusions.map((x) => (Number.isFinite(x) ? x : 0));
  const others = out.map((_, i) => i).filter((i) => i !== index);
  if (!others.length) return [v];
  const rest = 100 - v;
  const othersSum = others.reduce((a, i) => a + out[i], 0);
  const next = out.slice();
  next[index] = v;
  for (const i of others) next[i] = othersSum > 0 ? (out[i] / othersSum) * rest : rest / others.length;
  const rounded = next.map((x) => Math.round(x * 100) / 100);
  const drift = Math.round((100 - rounded.reduce((a, b) => a + b, 0)) * 100) / 100;
  if (drift !== 0) {
    const big = others.reduce((m, i) => (rounded[i] > rounded[m] ? i : m), others[0]);
    rounded[big] = Math.round((rounded[big] + drift) * 100) / 100;
  }
  return rounded;
}
