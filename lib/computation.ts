// Builds worked, step-by-step "computation" documents from each Research Tool's current inputs.
// Pure functions: the same CompDoc is shown on screen and written to PDF (lib/computation-pdf.ts).
import type { AnovaResult, DesignResult } from "./research-stats";

export type Block =
  | { t: "h"; text: string }
  | { t: "p"; text: string }
  | { t: "step"; text: string }
  | { t: "eq"; text: string }
  | { t: "table"; head: string[]; rows: string[][] };

export interface CompDoc { title: string; subtitle?: string; blocks: Block[] }

const n = (s: string) => (s.trim() === "" ? NaN : Number(s));
const f = (v: number, d = 2) =>
  Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : "-";
const g = (v: number) => (Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : "-");
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const eq = (...lines: string[]): Block => ({ t: "eq", text: lines.join("\n") });
const h = (text: string): Block => ({ t: "h", text });
const p = (text: string): Block => ({ t: "p", text });
const step = (text: string): Block => ({ t: "step", text });
const nm = (s: string, i: number, fallback = "Item") => s.trim() || `${fallback} ${i + 1}`;
const sq = (v: number) => g(v) + "^2";

/* ------------------------------------------------------------------ Formulation */
export function formulationDoc(batch: string, rows: { name: string; pct: string }[]): CompDoc | null {
  const B = n(batch);
  const used = rows.map((r, i) => ({ name: nm(r.name, i, "Ingredient"), pct: n(r.pct) })).filter((r) => Number.isFinite(r.pct));
  if (!(B > 0) || !used.length) return null;
  const grams = used.map((r) => (B * r.pct) / 100);
  return {
    title: "Ingredient formulation",
    blocks: [
      h("Method"),
      p("Each ingredient is a percentage of the total mixture, so its weight is the batch weight multiplied by the percentage."),
      eq("grams = batch weight x (percentage / 100)"),
      step(`Compute each ingredient for a ${g(B)} g batch.`),
      eq(...used.map((r, i) => `${r.name}: ${g(B)} x (${g(r.pct)} / 100) = ${f(grams[i])} g`)),
      step("Check that the parts make up the whole batch."),
      eq(`Percentages: ${used.map((r) => g(r.pct)).join(" + ")} = ${f(sum(used.map((r) => r.pct)))} %`,
        `Grams: ${grams.map((x) => f(x)).join(" + ")} = ${f(sum(grams))} g`),
      h("Result"),
      { t: "table", head: ["Ingredient", "Percentage", "Grams"], rows: [...used.map((r, i) => [r.name, f(r.pct) + " %", f(grams[i])]), ["Total", f(sum(used.map((r) => r.pct))) + " %", f(sum(grams))]] },
    ],
  };
}

/* ------------------------------------------------------------------ Pearson square */
export function pearsonDoc(nutrient: string, a: { name: string; v: string }, b: { name: string; v: string }, target: string, batch: string): CompDoc | null {
  const av = n(a.v), bv = n(b.v), tv = n(target);
  if (![av, bv, tv].every(Number.isFinite)) return null;
  const aLow = !(av > bv);
  const low = aLow ? a : b, high = aLow ? b : a;
  const lv = Math.min(av, bv), hv = Math.max(av, bv);
  if (!(lv < tv && tv < hv)) return null;
  const lowName = low.name.trim() || "Low feed", highName = high.name.trim() || "High feed";
  const pl = hv - tv, ph = tv - lv, tot = pl + ph;
  const pctL = (pl / tot) * 100, pctH = (ph / tot) * 100;
  const kg = n(batch);
  const blocks: Block[] = [
    h(`Pearson square for ${nutrient}`),
    p("The Pearson square balances one nutrient between two feeds (or feed groups). The target level goes in the center; each feed's share is found by subtracting diagonally, ignoring the sign."),
    step("Set up the square."),
    eq(`Top-left (lower feed):    ${lowName} = ${g(lv)}`, `Bottom-left (higher feed): ${highName} = ${g(hv)}`, `Center (target):          ${g(tv)}`),
    step("Subtract diagonally to get the parts of each feed."),
    eq(`Parts of ${lowName} = higher feed - target = ${g(hv)} - ${g(tv)} = ${g(pl)}`, `Parts of ${highName} = target - lower feed = ${g(tv)} - ${g(lv)} = ${g(ph)}`),
    step("Add the parts."),
    eq(`Total parts = ${g(pl)} + ${g(ph)} = ${g(tot)}`),
    step("Convert parts to percentages of the mix."),
    eq(`${lowName}: (${g(pl)} / ${g(tot)}) x 100 = ${f(pctL)} %`, `${highName}: (${g(ph)} / ${g(tot)}) x 100 = ${f(pctH)} %`),
    step("Check: the blend should land on the target."),
    eq(`(${f(pctL)} x ${g(lv)} + ${f(pctH)} x ${g(hv)}) / 100 = ${f((pctL * lv + pctH * hv) / 100, 3)}`),
    h("Result"),
  ];
  const rows = [
    [lowName, g(pl), f(pctL) + " %"],
    [highName, g(ph), f(pctH) + " %"],
    ["Total", g(tot), "100.00 %"],
  ];
  if (kg > 0) {
    rows[0].push(f((pctL / 100) * kg)); rows[1].push(f((pctH / 100) * kg)); rows[2].push(f(kg));
    blocks.push({ t: "table", head: ["Feed", "Parts", "Percent", "kg"], rows });
    blocks.push(eq(`kg of ${lowName} = ${f(pctL)} / 100 x ${g(kg)} = ${f((pctL / 100) * kg)}`, `kg of ${highName} = ${f(pctH)} / 100 x ${g(kg)} = ${f((pctH / 100) * kg)}`));
  } else blocks.push({ t: "table", head: ["Feed", "Parts", "Percent"], rows });
  return { title: "Feed formulation - Pearson square", blocks };
}

/* ------------------------------------------------------------------ Trial-and-error ration */
interface TrialRow { name: string; inc: string; price: string; v: Record<string, string> }

export function trialDoc(
  rows: TrialRow[],
  nutrients: readonly { id: string; label: string }[],
  min: Record<string, string>,
  max: Record<string, string>,
  batch: string,
): CompDoc | null {
  const used = rows.map((r, i) => ({ r, i, name: nm(r.name, i, "Ingredient"), inc: n(r.inc) })).filter((x) => Number.isFinite(x.inc) && x.inc > 0);
  if (!used.length) return null;
  const total = sum(used.map((x) => x.inc));
  const blocks: Block[] = [
    h("Method"),
    p("In the trial-and-error method you choose inclusion percentages, work out the nutrient level each ingredient contributes, add them up, and compare the result with your targets."),
    eq("contribution = inclusion % x ingredient nutrient / 100", "blend nutrient = sum of contributions"),
    step(`Check the inclusion total: ${used.map((x) => g(x.inc)).join(" + ")} = ${f(total)} %${Math.abs(total - 100) > 0.005 ? "  (not 100 %)" : ""}`),
  ];
  const results: { label: string; id: string; value: number }[] = [];
  for (const nu of nutrients) {
    const vals = used.map((x) => n(x.r.v[nu.id]));
    if (!vals.some(Number.isFinite)) continue;
    if (vals.some((v) => !Number.isFinite(v))) {
      blocks.push(step(`${nu.label}: not computed - an ingredient in the ration has no value for it.`));
      continue;
    }
    const contrib = used.map((x, k) => (x.inc * vals[k]) / 100);
    const dec = nu.id === "me" ? 1 : 3;
    blocks.push(step(`Blend ${nu.label}`));
    blocks.push({
      t: "table", head: ["Ingredient", "Incl. %", nu.label, "Contribution"],
      rows: [...used.map((x, k) => [x.name, f(x.inc), g(vals[k]), f(contrib[k], dec)]), ["Blend", f(total), "", f(sum(contrib), dec)]],
    });
    results.push({ label: nu.label, id: nu.id, value: sum(contrib) });
  }
  if (results.length) {
    blocks.push(h("Comparison with targets"));
    blocks.push({
      t: "table", head: ["Nutrient", "Blend", "Min", "Max", "Status"],
      rows: results.map((r) => {
        const lo = n(min[r.id] ?? ""), hi = n(max[r.id] ?? "");
        const status = Number.isFinite(lo) && r.value < lo - 1e-9 ? "Low" : Number.isFinite(hi) && r.value > hi + 1e-9 ? "High" : Number.isFinite(lo) || Number.isFinite(hi) ? "OK" : "-";
        return [r.label, f(r.value, r.id === "me" ? 0 : 2), Number.isFinite(lo) ? g(lo) : "-", Number.isFinite(hi) ? g(hi) : "-", status];
      }),
    });
  }
  const priced = used.every((x) => Number.isFinite(n(x.r.price)));
  const kg = n(batch);
  if (priced) {
    const costs = used.map((x) => (x.inc * n(x.r.price)) / 100);
    blocks.push(h("Cost"));
    blocks.push(eq("cost per kg of feed = sum of (inclusion % x price per kg / 100)"));
    blocks.push(eq(...used.map((x, k) => `${x.name}: ${g(x.inc)} x ${g(n(x.r.price))} / 100 = ${f(costs[k])}`), `Cost per kg of feed = ${f(sum(costs))}`));
  }
  if (kg > 0) {
    blocks.push(h(`Batch of ${g(kg)} kg`));
    blocks.push({
      t: "table", head: priced ? ["Ingredient", "kg", "Cost"] : ["Ingredient", "kg"],
      rows: used.map((x) => (priced ? [x.name, f((x.inc / 100) * kg), f((x.inc / 100) * kg * n(x.r.price))] : [x.name, f((x.inc / 100) * kg)])),
    });
  }
  return { title: "Feed formulation - trial and error", blocks };
}

/* ------------------------------------------------------------------ CRD ANOVA (sensory) */
export function crdDoc(res: AnovaResult | null, names: string[]): CompDoc | null {
  if (!res) return null;
  const tn = (i: number) => names[i]?.trim() || `T${i + 1}`;
  const sumSq = res.ssTot + res.cf;
  const sig = res.sig === "ns" ? "NOT significant" : `significant at the ${res.sig} level`;
  return {
    title: "One-way ANOVA (Completely Randomized Design)",
    blocks: [
      h("Hypotheses"),
      p(`H0: the ${res.t} treatment means are equal.  H1: at least one treatment mean is different.`),
      h("Treatment totals and means"),
      { t: "table", head: ["Treatment", "Total", "Mean"], rows: [...res.totals.map((v, i) => [tn(i), g(v), `${g(v)} / ${res.n} = ${f(res.means[i], 4)}`]), ["Grand", g(res.grandTotal), f(res.grandMean, 4)]] },
      step("Degrees of freedom"),
      eq(`df treatment = t - 1 = ${res.t} - 1 = ${res.dfT}`, `df error     = N - t = ${res.N} - ${res.t} = ${res.dfE}`, `df total     = N - 1 = ${res.N} - 1 = ${res.dfTot}`),
      step("Correction factor"),
      eq(`G = grand total = ${g(res.grandTotal)}`, `CF = G^2 / N = ${g(res.grandTotal)}^2 / ${res.N} = ${f(res.cf, 4)}`),
      step("Treatment sum of squares"),
      eq("SS treatment = sum(Tj^2 / n) - CF", `= (${res.totals.map((v) => `${g(v)}^2 / ${res.n}`).join(" + ")}) - ${f(res.cf, 4)}`, `= ${f(res.ssT, 4)}`),
      step("Total and error sums of squares"),
      eq(`SS total = sum(x^2) - CF = ${f(sumSq, 4)} - ${f(res.cf, 4)} = ${f(res.ssTot, 4)}`, `SS error = SS total - SS treatment = ${f(res.ssTot, 4)} - ${f(res.ssT, 4)} = ${f(res.ssE, 4)}`),
      step("Mean squares"),
      eq(`MS treatment = ${f(res.ssT, 4)} / ${res.dfT} = ${f(res.msT, 4)}`, `MS error     = ${f(res.ssE, 4)} / ${res.dfE} = ${f(res.msE, 4)}`),
      step("F-value"),
      eq(`F = MS treatment / MS error = ${f(res.msT, 4)} / ${f(res.msE, 4)} = ${f(res.f, 4)}`),
      h("ANOVA table"),
      { t: "table", head: ["Source", "df", "SS", "MS", "F"], rows: [["Treatment", String(res.dfT), f(res.ssT), f(res.msT), f(res.f)], ["Error", String(res.dfE), f(res.ssE), f(res.msE), ""], ["Total", String(res.dfTot), f(res.ssTot), "", ""]] },
      step("Decision"),
      eq(`Tabular F (${res.dfT}, ${res.dfE}) at 5% = ${f(res.f05)}`, `Tabular F (${res.dfT}, ${res.dfE}) at 1% = ${f(res.f01)}`, `Computed F = ${f(res.f)}   p = ${res.p < 0.0001 ? "<0.0001" : f(res.p, 4)}`),
      p(`The treatment effect is ${sig}. ${res.sig === "ns" ? "There is no statistical evidence that the treatment means differ." : "At least one treatment mean differs; use a multiple-range test (for example Duncan's) to find which."}`),
      step("Coefficient of variation and standard error"),
      eq(`CV = sqrt(MS error) / grand mean x 100 = sqrt(${f(res.msE, 4)}) / ${f(res.grandMean, 4)} x 100 = ${f(res.cv)} %`, `SE of a treatment mean = sqrt(MS error / n) = sqrt(${f(res.msE, 4)} / ${res.n}) = ${f(res.se, 4)}`),
    ],
  };
}

/* ------------------------------------------------------------------ RCBD / Latin square / Factorial */
type Kind = "rcbd" | "latin" | "factorial";

const DF_FORMULAS: Record<Kind, string[]> = {
  rcbd: ["b - 1", "t - 1"],
  latin: ["n - 1", "n - 1", "n - 1"],
  factorial: ["a - 1", "b - 1", "(a - 1)(b - 1)"],
};
const DF_ERR: Record<Kind, string> = { rcbd: "(t - 1)(b - 1)", latin: "(n - 1)(n - 2)", factorial: "ab(r - 1)" };
const TITLES: Record<Kind, string> = {
  rcbd: "Randomized Complete Block Design (RCBD) - ANOVA",
  latin: "Latin Square Design - ANOVA",
  factorial: "Two-factor factorial (CRD) - ANOVA",
};
const DESC: Record<Kind, string> = {
  rcbd: "Units are grouped into blocks and every treatment appears once in each block. Block variation is removed from the error. b = blocks, t = treatments.",
  latin: "Two blocking factors (rows and columns); each treatment appears once per row and once per column. n = rows = columns = treatments.",
  factorial: "Two factors are tested together with their interaction, with equal replication. a, b = levels of factors A and B; r = replicates per combination.",
};

export function designDoc(res: DesignResult | null, kind: Kind): CompDoc | null {
  if (!res) return null;
  const N = res.N, G = res.grandMean * N, cf = (G * G) / N;
  const lv = res.means.map((m) => m.items.length);
  const sources = res.rows.filter((r) => r.source !== "Error" && r.source !== "Total");
  const err = res.rows.find((r) => r.source === "Error")!;
  const tot = res.rows.find((r) => r.source === "Total")!;

  // per-source group of totals (when recoverable from the marginal means) and the divisor used in SS = sum(T^2)/divisor - CF
  type Grp = { totals: number[]; divisor: number } | null;
  const grp = (mi: number, per: number): Grp => ({ totals: res.means[mi].items.map((it) => it.mean * per), divisor: per });
  let groups: Grp[];
  let note = "";
  if (kind === "rcbd") groups = [grp(1, lv[0]), grp(0, lv[1])]; // Block, Treatment
  else if (kind === "latin") groups = [null, null, grp(0, lv[0])]; // Row, Column, Treatment
  else {
    const a = lv[0], b = lv[1], r = N / (a * b);
    groups = [grp(0, b * r), grp(1, a * r), null]; // A, B, interaction (handled below)
    note = `r = N / (a x b) = ${N} / (${a} x ${b}) = ${g(r)}`;
  }

  const blocks: Block[] = [h("Design"), p(DESC[kind]), p(`Total observations N = ${N}.  Grand total G = ${f(G, 4)}.  Grand mean = ${f(res.grandMean, 4)}.`)];
  if (note) blocks.push(eq(note));

  blocks.push(step("Degrees of freedom"));
  blocks.push(eq(...sources.map((r, i) => `df ${r.source} = ${DF_FORMULAS[kind][i]} = ${r.df}`), `df error = ${DF_ERR[kind]} = ${err.df}`, `df total = N - 1 = ${N} - 1 = ${tot.df}`));

  blocks.push(step("Correction factor"));
  blocks.push(eq(`CF = G^2 / N = ${f(G, 4)}^2 / ${N} = ${f(cf, 4)}`));

  blocks.push(step("Sums of squares"));
  const ssLines: string[] = [];
  sources.forEach((r, i) => {
    const gr = groups[i];
    if (gr) {
      const s2 = sum(gr.totals.map((v) => v * v));
      const list = gr.totals.length <= 8 ? gr.totals.map((v) => sq(v)).join(" + ") : `sum of ${gr.totals.length} squared totals`;
      ssLines.push(`SS ${r.source} = (${list}) / ${g(gr.divisor)} - CF = ${f(s2 / gr.divisor, 4)} - ${f(cf, 4)} = ${f(r.ss, 4)}`);
    } else if (kind === "factorial") {
      const a = lv[0], b = lv[1], rep = N / (a * b);
      const cells = res.means[2].items.map((it) => it.mean * rep);
      const ssCells = sum(cells.map((v) => v * v)) / rep - cf;
      ssLines.push(`SS cells = sum(cell total^2) / r - CF = ${f(sum(cells.map((v) => v * v)) / rep, 4)} - ${f(cf, 4)} = ${f(ssCells, 4)}`);
      ssLines.push(`SS ${r.source} = SS cells - SS ${sources[0].source} - SS ${sources[1].source} = ${f(ssCells, 4)} - ${f(sources[0].ss, 4)} - ${f(sources[1].ss, 4)} = ${f(r.ss, 4)}`);
    } else {
      ssLines.push(`SS ${r.source} = sum(${r.source.toLowerCase()} total^2) / n - CF = ${f(r.ss, 4)}`);
    }
  });
  ssLines.push(`SS total = sum(x^2) - CF = ${f(tot.ss + cf, 4)} - ${f(cf, 4)} = ${f(tot.ss, 4)}`);
  ssLines.push(`SS error = SS total - ${sources.map((r) => "SS " + r.source).join(" - ")} = ${f(tot.ss, 4)} - ${sources.map((r) => f(r.ss, 4)).join(" - ")} = ${f(err.ss, 4)}`);
  blocks.push(eq(...ssLines));

  blocks.push(step("Mean squares"));
  blocks.push(eq(...[...sources, err].map((r) => `MS ${r.source} = SS / df = ${f(r.ss, 4)} / ${r.df} = ${f(r.ms, 4)}`)));
  blocks.push(step("F-values"));
  blocks.push(eq(...sources.map((r) => `F ${r.source} = MS ${r.source} / MS error = ${f(r.ms, 4)} / ${f(err.ms, 4)} = ${f(r.f ?? NaN, 4)}`)));

  blocks.push(h("ANOVA table"));
  blocks.push({ t: "table", head: ["Source", "df", "SS", "MS", "F"], rows: res.rows.map((r) => [r.source, String(r.df), f(r.ss), Number.isFinite(r.ms) ? f(r.ms) : "", r.f === undefined ? "" : f(r.f)]) });

  blocks.push(step("Decision (compare computed F with tabular F)"));
  blocks.push({
    t: "table", head: ["Source", "F", "F 5%", "F 1%", "p", "Result"],
    rows: sources.map((r) => [r.source, f(r.f ?? NaN), f(r.f05 ?? NaN), f(r.f01 ?? NaN), r.p === undefined ? "-" : r.p < 0.0001 ? "<0.0001" : f(r.p, 4), r.sig === "ns" ? "Not significant" : `Significant at ${r.sig}`]),
  });
  blocks.push(p("A significant F means at least one mean differs; follow up with a multiple-range test to find which."));
  blocks.push(step("Coefficient of variation"));
  blocks.push(eq(`CV = sqrt(MS error) / grand mean x 100 = sqrt(${f(err.ms, 4)}) / ${f(res.grandMean, 4)} x 100 = ${f(res.cv)} %`));
  for (const m of res.means) blocks.push(h(m.title), { t: "table", head: ["Level", "Mean"], rows: m.items.map((it) => [it.name, f(it.mean)]) });
  return { title: TITLES[kind], blocks };
}

/* ------------------------------------------------------------------ Yield & recovery */
export function recoveryDoc(mix: string, rows: { name: string; w: string }[]): CompDoc | null {
  const M = n(mix);
  const used = rows.map((r, i) => ({ name: nm(r.name, i, "Treatment"), w: n(r.w) })).filter((r) => Number.isFinite(r.w));
  if (!(M > 0) || !used.length) return null;
  const rec = used.map((r) => (r.w / M) * 100);
  const hi = rec.indexOf(Math.max(...rec)), lo = rec.indexOf(Math.min(...rec));
  return {
    title: "Processing yield and cooking recovery",
    blocks: [
      h("Method"),
      p("Processing yield is the measured weight of the finished product. Cooking recovery compares it with the weight of the original mixture."),
      eq("cooking recovery (%) = processed weight / original mixture weight x 100", "weight loss = original mixture weight - processed weight"),
      step(`Compute each treatment (original mixture = ${g(M)} g).`),
      eq(...used.map((r, i) => `${r.name}: ${g(r.w)} / ${g(M)} = ${f(r.w / M, 6)};  x 100 = ${f(rec[i])} %`)),
      h("Result"),
      { t: "table", head: ["Treatment", "Yield (g)", "Loss (g)", "Recovery"], rows: used.map((r, i) => [r.name, f(r.w, 1), f(M - r.w, 1), f(rec[i]) + " %"]) },
      p(`Highest recovery: ${used[hi].name} (${f(rec[hi])} %).  Lowest: ${used[lo].name} (${f(rec[lo])} %). A higher recovery means more finished product remained relative to the original mixture; it says nothing about sensory quality or safety.`),
    ],
  };
}

/* ------------------------------------------------------------------ Production cost */
export function costDoc(
  ing: { name: string; price: string; pack: string; used: string }[],
  ind: { name: string; cost: string }[],
  units: string,
): CompDoc | null {
  const lines = ing.map((r, i) => ({ name: nm(r.name, i, "Ingredient"), price: n(r.price), pack: n(r.pack), used: n(r.used) })).filter((r) => [r.price, r.pack, r.used].every(Number.isFinite) && r.pack > 0);
  if (!lines.length) return null;
  const costs = lines.map((r) => (r.price * r.used) / r.pack);
  const ingTotal = sum(costs);
  const inds = ind.map((r, i) => ({ name: nm(r.name, i, "Cost"), c: n(r.cost) })).filter((r) => Number.isFinite(r.c));
  const indTotal = sum(inds.map((r) => r.c));
  const total = ingTotal + indTotal;
  const u = n(units);
  const blocks: Block[] = [
    h("Method"),
    p("Ingredient cost is prorated from the pack price by the amount actually used. Total production cost adds the indirect costs."),
    eq("ingredient cost = pack price x (amount used / pack size)", "total production cost = ingredient cost + indirect cost"),
    step("Ingredient costs"),
    eq(...lines.map((r, i) => `${r.name}: PHP ${g(r.price)} x (${g(r.used)} / ${g(r.pack)}) = PHP ${f(costs[i])}`), `Total ingredient cost = ${costs.map((c) => f(c)).join(" + ")} = PHP ${f(ingTotal)}`),
  ];
  if (inds.length) blocks.push(step("Indirect costs"), eq(...inds.map((r) => `${r.name}: PHP ${f(r.c)}`), `Total indirect cost = ${inds.map((r) => f(r.c)).join(" + ")} = PHP ${f(indTotal)}`));
  blocks.push(step("Total production cost"), eq(`PHP ${f(ingTotal)} + PHP ${f(indTotal)} = PHP ${f(total)}`));
  if (u > 0) blocks.push(step("Cost per unit"), eq(`PHP ${f(total)} / ${g(u)} units = PHP ${f(total / u)} per unit`));
  blocks.push(h("Summary"), {
    t: "table", head: ["Item", "Cost (PHP)"],
    rows: [...lines.map((r, i) => [r.name, f(costs[i])]), ["Total ingredient cost", f(ingTotal)], ...inds.map((r) => [r.name, f(r.c)]), ["Total indirect cost", f(indTotal)], ["Total production cost", f(total)], ...(u > 0 ? [["Cost per unit", f(total / u)]] : [])],
  });
  return { title: "Production cost", blocks };
}

/* ------------------------------------------------------------------ Consumer preference % */
export function consumerDoc(college: string, hs: string, rows: { name: string; c: string; h: string }[]): CompDoc | null {
  const tc = n(college), th = n(hs);
  if (!(tc > 0) || !(th > 0)) return null;
  const used = rows.map((r, i) => ({ name: nm(r.name, i, "Treatment"), c: n(r.c), h: n(r.h) })).filter((r) => Number.isFinite(r.c) || Number.isFinite(r.h));
  if (!used.length) return null;
  const c = (x: number) => (Number.isFinite(x) ? x : 0);
  return {
    title: "Consumer preference percentages",
    blocks: [
      h("Method"),
      p(`Respondents: ${g(tc)} college, ${g(th)} high school (${g(tc + th)} total). Each percentage is a count divided by the relevant number of respondents.`),
      eq("percentage = count / respondents x 100", "overall % = (college count + high-school count) / (college total + high-school total) x 100"),
      step("Compute each treatment."),
      eq(...used.flatMap((r) => [
        `${r.name}: college ${g(c(r.c))} / ${g(tc)} x 100 = ${f((c(r.c) / tc) * 100, 1)} %;  high school ${g(c(r.h))} / ${g(th)} x 100 = ${f((c(r.h) / th) * 100, 1)} %`,
        `${" ".repeat(r.name.length)}  overall (${g(c(r.c))} + ${g(c(r.h))}) / ${g(tc + th)} x 100 = ${f(((c(r.c) + c(r.h)) / (tc + th)) * 100, 1)} %`,
      ])),
      h("Result"),
      { t: "table", head: ["Treatment", "College n", "College %", "HS n", "HS %", "Overall %"], rows: used.map((r) => [r.name, g(c(r.c)), f((c(r.c) / tc) * 100, 1), g(c(r.h)), f((c(r.h) / th) * 100, 1), f(((c(r.c) + c(r.h)) / (tc + th)) * 100, 1)]) },
    ],
  };
}

/* ------------------------------------------------------------------ Aerobic plate count */
export function plateDoc(colonies: string, dilExp: string, vol: string): CompDoc | null {
  const c = n(colonies), x = n(dilExp), v = n(vol);
  if (![c, x, v].every(Number.isFinite) || !(v > 0)) return null;
  const df = Math.pow(10, x);
  const cfu = (c * df) / v;
  return {
    title: "Aerobic plate count",
    blocks: [
      h("Method"),
      p("The viable count is estimated from a plate in the countable range (usually 25-250 colonies) by correcting for the dilution and the volume plated."),
      eq("CFU/mL = colonies x dilution factor / volume plated (mL)", "dilution factor = 10^x for a 10^-x dilution"),
      step("Substitute."),
      eq(`Dilution factor = 10^${g(x)} = ${g(df)}`, `CFU/mL = ${g(c)} x ${g(df)} / ${g(v)} = ${f(cfu, 0)}`, `        = ${cfu.toExponential(2)} CFU/mL`),
      p("This is a single-plate estimate for illustration. Report counts with the laboratory's own method, replicate plates and units."),
    ],
  };
}
