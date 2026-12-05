---
tags: [tool-utils, research, statistics]
aliases: [research page, thesis calculators]
---
# Research Tools

Route `/research`. UI: `components/ResearchTools.tsx`. Math: `lib/research-stats.ts`. See [[architecture]].

Based on the onion-chives cheese spread thesis (5 treatments T1–T5, 900 g batch, CRD).

## Tabs and formulas
| Tab | Formula |
|---|---|
| Formulation | grams = batch × % ÷ 100 |
| Feed Formulation | Pearson square + trial-and-error. See below |
| Sensory & ANOVA | CF = G²/N; SSt = Σ(Tj²/n) − CF; SSe = SStot − SSt; F = MSt/MSe; CV = √MSe / grand mean × 100; SE = √(MSe/n) |
| ANOVA Designs | Selector: CRD (reuses Sensory tab), RCBD, Latin Square, two-factor Factorial. See below |
| Yield & Recovery | recovery % = processed ÷ mixture × 100 |
| Production Cost | price × (used ÷ pack size); total = ingredient + indirect |
| Consumer % | count ÷ respondents × 100 |
| Plate Count | CFU/mL = colonies × 10^x ÷ volume plated |

F p-value / critical F: regularized incomplete beta + bisection (no dependencies).

## ANOVA designs (`components/AnovaDesigns.tsx`)
| Design | Input | Error df | Functions |
|---|---|---|---|
| CRD | totals or raw matrix | N − t | `anovaFromSummary`, `anovaFromMatrix` |
| RCBD | blocks = rows, treatments = columns, 1 value per cell | (t−1)(b−1) | `anovaRcbd` |
| Latin Square | n×n values + n×n treatment labels (each once per row/col) | (n−1)(n−2) | `anovaLatin` |
| Factorial (2 factors) | long format `A B value`, balanced, r ≥ 2 | ab(r−1) | `anovaFactorial` |

All return `DesignResult` rows (df, SS, MS, F, p, tabular F 5%/1%) plus marginal means. Sample data in the UI is illustrative, not from the thesis.
Verified by hand: RCBD sample SSt 28.667 / SSb 18; Latin sample SSt 218; factorial sample SSA 0.75, SSB 216.75, SSAB 36.75, SSE 8.
Not supported: unbalanced factorials, 3+ factors, missing-plot RCBD.

## Feed formulation (`components/FeedFormulation.tsx`, `lib/feed-formulation.ts`)
- **Pearson square**: one nutrient, two feeds/groups. parts(low feed) = high − target; parts(high feed) = target − low; % = parts ÷ total × 100. Target must be strictly between the two levels. Check: maize 9 / groundnut cake 45 / target 20 → 25 : 11 parts → 69.44 % / 30.56 %.
- **Trial-and-error**: ration table (inclusion %, ₱/kg, CP, ME, CF, Ca, P), blend = Σ(incl % × nutrient) ÷ 100, optional min/max targets with ok/low/high status, cost per kg, batch kg. Nutrient values are entered by the user — no built-in ingredient database. Blank nutrient for a used ingredient makes that blend value "—".
- Sliders: Pearson levels/target/batch (range per nutrient: CP/CF 0–100, ME 0–5000, Ca/P 0–40); trial-and-error inclusion % with "keep total at 100%" (`balanceTo100` rescales the other ingredients proportionally, exact 100.00 total) and batch kg.
- Not supported: least-cost linear programming, multi-nutrient simultaneous (algebraic / simultaneous equations) solving.

## Computation view + PDF
Every research tool renders `<ComputationView doc={...Doc(inputs)} />` below its panels: "View computation" shows the worked solution on screen, "Download PDF" saves it.
- `lib/computation.ts`: one pure builder per tool (`formulationDoc`, `pearsonDoc`, `trialDoc`, `crdDoc`, `designDoc(res, kind)`, `recoveryDoc`, `costDoc`, `consumerDoc`, `plateDoc`). Each returns a `CompDoc` of blocks (`h`, `p`, `step`, `eq`, `table`) or `null` when inputs are invalid (buttons disable).
- `lib/computation-pdf.ts`: renders a `CompDoc` with pdf-lib, A4, standard fonts only. `pdfSafe` maps ₱→"PHP " and replaces non-Latin-1 characters with "?". Headings/steps keep with following content; tables repeat their header across pages; footer "Page x of y".
- To add a tool: write a `xxxDoc` builder, render `<ComputationView doc={...} />`. Keep builder text ASCII-friendly.
- Builder text is separate from the on-screen result panels, so a formula change must be made in both.

## Check values (color, Appendix E)
Totals 75, 55, 60, 66, 73; n = 21; Σx² = 1177 → SSt ≈ 13.65, SSe ≈ 132.48, MSt 3.41, MSe 1.32, F 2.58, F(5%) 2.46, F(1%) 3.51, CV ≈ 36.7, significant at 5%.
Cooking recovery T5: 634.3 ÷ 900 = 70.48 %. Production cost total ₱203.16.

## Known caveats
- Thesis says 25 panelists but appendix tables and df use 21 per treatment. The tool uses whatever n is entered.
- Duncan's multiple range test (DMRT) is **not implemented**.
- Consumer % has no prefilled data (source table was illegible).

## Backlog
- [ ] DMRT (needs studentized-range or verified Duncan table)
- [ ] Export results to CSV
- [ ] Per-attribute presets (aroma, flavor, etc.)
