"use client";

import { useMemo, useState } from "react";
import ComputationView from "@/components/ComputationView";
import { consumerDoc, costDoc, crdDoc, formulationDoc, plateDoc, recoveryDoc } from "@/lib/computation";
import AnovaDesigns from "@/components/AnovaDesigns";
import FeedFormulation from "@/components/FeedFormulation";
import SliderField from "@/components/SliderField";
import type { ResearchId } from "@/lib/tools-content";
import {
  anovaFromMatrix, anovaFromSummary, cfuPerMl, cookingRecovery, parseMatrix, pct, type AnovaResult,
} from "@/lib/research-stats";

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const fmt = (v: number, d = 2) => (Number.isFinite(v) ? v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");

/** One research calculator, chosen by the route (/research/[tool]). */
export default function ResearchTool({ id }: { id: ResearchId }) {
  switch (id) {
    case "formulation": return <Formulation />;
    case "feed": return <FeedFormulation />;
    case "sensory": return <Sensory />;
    case "designs": return <AnovaDesigns crd={<Sensory />} />;
    case "recovery": return <Recovery />;
    case "cost": return <Cost />;
    case "consumer": return <Consumer />;
    case "plate": return <PlateCount />;
  }
}

/* ---------- Formulation: % -> grams ---------- */
function Formulation() {
  const [batch, setBatch] = useState("900");
  const [rows, setRows] = useState([
    { name: "Cheese", pct: "50" },
    { name: "Water", pct: "47" },
    { name: "Onion chives", pct: "3" },
  ]);
  const total = rows.reduce((a, r) => a + (num(r.pct) || 0), 0);
  const upd = (i: number, k: "name" | "pct", v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Batch</h2>
        <SliderField label="Total batch weight" unit="g" value={batch} onChange={setBatch} min={100} max={5000} step={10} />
        <h2>Ingredients (% of mixture)</h2>
        {rows.map((r, i) => (
          <div className="row" key={i}>
            <label style={{ flex: 2 }}>Name<input value={r.name} onChange={(e) => upd(i, "name", e.target.value)} /></label>
            <div style={{ flex: 1, marginBottom: 12 }}>
              <span style={{ display: "block", fontSize: ".92rem", fontWeight: 500, marginBottom: 6 }}>%</span>
              <SliderField compact ariaLabel={`${r.name || "Ingredient"} percentage`} value={r.pct} onChange={(v) => upd(i, "pct", v)} min={0} max={100} step={0.5} />
            </div>
            <button className="ghost icon-btn" aria-label={`Remove ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <div className="actions"><button className="ghost" onClick={() => setRows([...rows, { name: "", pct: "" }])}>+ Add ingredient</button></div>
      </section>
      <section className="panel">
        <h2>Result</h2>
        <table className="rt"><thead><tr><th>Ingredient</th><th>%</th><th>Grams</th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={i}><td>{r.name || "—"}</td><td>{fmt(num(r.pct), 2)}</td><td>{fmt((num(batch) * num(r.pct)) / 100)}</td></tr>)}
            <tr className="total"><td>Total</td><td>{fmt(total)}</td><td>{fmt((num(batch) * total) / 100)}</td></tr>
          </tbody>
        </table>
        {Math.abs(total - 100) > 0.001 && <p className="error">Percentages add up to {fmt(total)}%, not 100%.</p>}
        <code className="payload">grams = batch weight × (percentage ÷ 100)</code>
      </section>
    </div>
    <ComputationView doc={formulationDoc(batch, rows)} />
    </>
  );
}

/* ---------- Sensory means + one-way CRD ANOVA ---------- */
const THESIS_COLOR = { totals: "75, 55, 60, 66, 73", n: "21", sumSq: "1177" };

function Sensory() {
  const [mode, setMode] = useState<"raw" | "summary">("summary");
  const [raw, setRaw] = useState("");
  const [labels, setLabels] = useState("T1, T2, T3, T4, T5");
  const [totals, setTotals] = useState(THESIS_COLOR.totals);
  const [n, setN] = useState(THESIS_COLOR.n);
  const [sumSq, setSumSq] = useState(THESIS_COLOR.sumSq);

  const { result, error } = useMemo<{ result: AnovaResult | null; error?: string }>(() => {
    if (mode === "raw") {
      const { rows, error } = parseMatrix(raw);
      if (error) return { result: null, error };
      const r = anovaFromMatrix(rows);
      return r ? { result: r } : { result: null, error: "Need at least 2 treatments and 2 rows." };
    }
    const t = totals.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (t.some((v) => !Number.isFinite(v))) return { result: null, error: "Treatment totals must be numbers." };
    const r = anovaFromSummary(t, num(n), num(sumSq));
    return r ? { result: r } : { result: null, error: "Check the inputs — error sum of squares must be positive." };
  }, [mode, raw, totals, n, sumSq]);

  const names = labels.split(/[,;\n]+/).map((s) => s.trim());
  const name = (i: number) => names[i] || `T${i + 1}`;

  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Input</h2>
        <div className="seg" role="group" aria-label="Input mode">
          <button className={mode === "summary" ? "active" : ""} onClick={() => setMode("summary")}>From totals</button>
          <button className={mode === "raw" ? "active" : ""} onClick={() => setMode("raw")}>Raw scores</button>
        </div>
        <label>Treatment names (comma separated)<input value={labels} onChange={(e) => setLabels(e.target.value)} /></label>
        {mode === "raw" ? (
          <label>
            Scores — one panelist per row, one treatment per column
            <textarea rows={10} value={raw} onChange={(e) => setRaw(e.target.value)} spellCheck={false} placeholder={"2 2 2 3 5\n3 3 4 3 4\n…"} />
            <small>Paste from Excel or type values separated by spaces, tabs or commas. A text header row is ignored.</small>
          </label>
        ) : (
          <>
            <label>Treatment totals<input value={totals} onChange={(e) => setTotals(e.target.value)} />
              <small>Column totals, in the same order as the names. Prefilled with the thesis color table (Appendix E).</small></label>
            <div className="two">
              <label>Observations per treatment (n)<input value={n} onChange={(e) => setN(e.target.value)} inputMode="numeric" /></label>
              <label>Σx² (sum of all squared scores)<input value={sumSq} onChange={(e) => setSumSq(e.target.value)} inputMode="decimal" /></label>
            </div>
          </>
        )}
        <div className="actions">
          <button className="ghost" onClick={() => { setMode("summary"); setTotals(THESIS_COLOR.totals); setN(THESIS_COLOR.n); setSumSq(THESIS_COLOR.sumSq); setLabels("T1, T2, T3, T4, T5"); }}>
            Load thesis color example
          </button>
        </div>
        <code className="payload">CF = G²/N · SSt = Σ(Tj²/n) − CF · SSe = SStotal − SSt · F = MSt / MSe</code>
      </section>

      <section className="panel">
        <h2>Result</h2>
        {!result && <p className="muted error">{error ?? "Enter data to see results."}</p>}
        {result && (
          <>
            <table className="rt"><thead><tr><th>Treatment</th><th>Total</th><th>Mean</th></tr></thead>
              <tbody>
                {result.totals.map((v, i) => <tr key={i}><td>{name(i)}</td><td>{fmt(v, 0)}</td><td>{fmt(result.means[i])}</td></tr>)}
                <tr className="total"><td>Grand</td><td>{fmt(result.grandTotal, 0)}</td><td>{fmt(result.grandMean)}</td></tr>
              </tbody>
            </table>
            <h2>ANOVA (CRD)</h2>
            <table className="rt"><thead><tr><th>Source</th><th>df</th><th>SS</th><th>MS</th><th>F</th></tr></thead>
              <tbody>
                <tr><td>Treatment</td><td>{result.dfT}</td><td>{fmt(result.ssT)}</td><td>{fmt(result.msT)}</td><td>{fmt(result.f)}</td></tr>
                <tr><td>Error</td><td>{result.dfE}</td><td>{fmt(result.ssE)}</td><td>{fmt(result.msE)}</td><td></td></tr>
                <tr className="total"><td>Total</td><td>{result.dfTot}</td><td>{fmt(result.ssTot)}</td><td></td><td></td></tr>
              </tbody>
            </table>
            <p>
              Tabular F: <strong>{fmt(result.f05)}</strong> (5%) · <strong>{fmt(result.f01)}</strong> (1%) · p = {result.p < 0.0001 ? "<0.0001" : fmt(result.p, 4)}
            </p>
            <p>
              <strong>{result.sig === "ns" ? "Not significant" : `Significant at ${result.sig}`}</strong>
              {result.sig === "ns" ? " — no statistical difference among treatment means." : " — at least one treatment mean differs; follow up with a multiple-range test."}
            </p>
            <p className="muted">CV = {fmt(result.cv)}% · SE of a treatment mean = {fmt(result.se, 3)} · n = {result.n} per treatment, N = {result.N}</p>
          </>
        )}
      </section>
    </div>
    <ComputationView doc={crdDoc(result, names)} />
    </>
  );
}

/* ---------- Yield & cooking recovery ---------- */
function Recovery() {
  const [mix, setMix] = useState("900");
  const [rows, setRows] = useState([
    { name: "T1 (4 wks)", w: "625.3" }, { name: "T2 (3 wks)", w: "590.7" }, { name: "T3 (2 wks)", w: "598.1" },
    { name: "T4 (1 wk)", w: "628.9" }, { name: "T5 (0 wk)", w: "634.3" },
  ]);
  const upd = (i: number, k: "name" | "w", v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Input</h2>
        <label>Original mixture weight (g)<input value={mix} onChange={(e) => setMix(e.target.value)} inputMode="decimal" /></label>
        {rows.map((r, i) => (
          <div className="row" key={i}>
            <label style={{ flex: 2 }}>Treatment<input value={r.name} onChange={(e) => upd(i, "name", e.target.value)} /></label>
            <label style={{ flex: 1 }}>Processed (g)<input value={r.w} onChange={(e) => upd(i, "w", e.target.value)} inputMode="decimal" /></label>
            <button className="ghost icon-btn" aria-label={`Remove ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <div className="actions"><button className="ghost" onClick={() => setRows([...rows, { name: `T${rows.length + 1}`, w: "" }])}>+ Add treatment</button></div>
      </section>
      <section className="panel">
        <h2>Result</h2>
        <table className="rt"><thead><tr><th>Treatment</th><th>Yield (g)</th><th>Loss (g)</th><th>Recovery</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><td>{r.name || "—"}</td><td>{fmt(num(r.w), 1)}</td><td>{fmt(num(mix) - num(r.w), 1)}</td><td>{fmt(cookingRecovery(num(r.w), num(mix)))}%</td></tr>
            ))}
          </tbody>
        </table>
        <code className="payload">cooking recovery (%) = processed weight ÷ original mixture weight × 100</code>
      </section>
    </div>
    <ComputationView doc={recoveryDoc(mix, rows)} />
    </>
  );
}

/* ---------- Production cost ---------- */
type Line = { name: string; price: string; pack: string; used: string };
function Cost() {
  const [ing, setIng] = useState<Line[]>([
    { name: "Cheese", price: "46", pack: "150", used: "450" },
    { name: "Onion chives", price: "10", pack: "125", used: "27" },
  ]);
  const [ind, setInd] = useState([{ name: "Cups", cost: "47" }, { name: "Transportation", cost: "16" }]);
  const [units, setUnits] = useState("");
  const updI = (i: number, k: keyof Line, v: string) => setIng(ing.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const updD = (i: number, k: "name" | "cost", v: string) => setInd(ind.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const lineCost = (r: Line) => (num(r.price) * num(r.used)) / num(r.pack);
  const ingTotal = ing.reduce((a, r) => a + (lineCost(r) || 0), 0);
  const indTotal = ind.reduce((a, r) => a + (num(r.cost) || 0), 0);
  const total = ingTotal + indTotal;
  const u = num(units);
  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Ingredients</h2>
        {ing.map((r, i) => (
          <div key={i}>
            <div className="two">
              <label>Name<input value={r.name} onChange={(e) => updI(i, "name", e.target.value)} /></label>
              <label>Pack price (₱)<input value={r.price} onChange={(e) => updI(i, "price", e.target.value)} inputMode="decimal" /></label>
              <label>Pack size (g)<input value={r.pack} onChange={(e) => updI(i, "pack", e.target.value)} inputMode="decimal" /></label>
              <label>Amount used (g)<input value={r.used} onChange={(e) => updI(i, "used", e.target.value)} inputMode="decimal" /></label>
            </div>
            <div className="actions" style={{ marginTop: 0, marginBottom: 12 }}>
              <button className="ghost" onClick={() => setIng(ing.filter((_, j) => j !== i))}>Remove {r.name || "item"}</button>
            </div>
          </div>
        ))}
        <div className="actions"><button className="ghost" onClick={() => setIng([...ing, { name: "", price: "", pack: "", used: "" }])}>+ Add ingredient</button></div>
        <h2>Indirect costs</h2>
        {ind.map((r, i) => (
          <div className="row" key={i}>
            <label style={{ flex: 2 }}>Name<input value={r.name} onChange={(e) => updD(i, "name", e.target.value)} /></label>
            <label style={{ flex: 1 }}>₱<input value={r.cost} onChange={(e) => updD(i, "cost", e.target.value)} inputMode="decimal" /></label>
            <button className="ghost icon-btn" aria-label={`Remove ${r.name}`} onClick={() => setInd(ind.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <div className="actions"><button className="ghost" onClick={() => setInd([...ind, { name: "", cost: "" }])}>+ Add indirect cost</button></div>
        <h2>Optional</h2>
        <label>Number of saleable units (e.g. bottles)<input value={units} onChange={(e) => setUnits(e.target.value)} inputMode="numeric" /><small>Needed for a cost per unit.</small></label>
      </section>
      <section className="panel">
        <h2>Result</h2>
        <table className="rt"><thead><tr><th>Item</th><th>Cost (₱)</th></tr></thead>
          <tbody>
            {ing.map((r, i) => <tr key={i}><td>{r.name || "—"}</td><td>{fmt(lineCost(r))}</td></tr>)}
            <tr className="total"><td>Total ingredient cost</td><td>{fmt(ingTotal)}</td></tr>
            {ind.map((r, i) => <tr key={i}><td>{r.name || "—"}</td><td>{fmt(num(r.cost))}</td></tr>)}
            <tr className="total"><td>Total indirect cost</td><td>{fmt(indTotal)}</td></tr>
            <tr className="total"><td><strong>Total production cost</strong></td><td><strong>{fmt(total)}</strong></td></tr>
            {u > 0 && <tr><td>Cost per unit</td><td>{fmt(total / u)}</td></tr>}
          </tbody>
        </table>
        <code className="payload">ingredient cost = pack price × (amount used ÷ pack size) · total = ingredient + indirect</code>
      </section>
    </div>
    <ComputationView doc={costDoc(ing, ind, units)} />
    </>
  );
}

/* ---------- Consumer preference % ---------- */
function Consumer() {
  const [college, setCollege] = useState("10");
  const [hs, setHs] = useState("10");
  const [rows, setRows] = useState([{ name: "T1", c: "", h: "" }, { name: "T2", c: "", h: "" }, { name: "T3", c: "", h: "" }, { name: "T4", c: "", h: "" }, { name: "T5", c: "", h: "" }]);
  const upd = (i: number, k: "name" | "c" | "h", v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const tc = num(college), th = num(hs);
  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Respondents</h2>
        <div className="two">
          <label>College total<input value={college} onChange={(e) => setCollege(e.target.value)} inputMode="numeric" /></label>
          <label>High-school total<input value={hs} onChange={(e) => setHs(e.target.value)} inputMode="numeric" /></label>
        </div>
        <h2>Count per category (e.g. “most preferred”)</h2>
        {rows.map((r, i) => (
          <div className="row" key={i}>
            <label style={{ flex: 1 }}>Treatment<input value={r.name} onChange={(e) => upd(i, "name", e.target.value)} /></label>
            <label style={{ flex: 1 }}>College<input value={r.c} onChange={(e) => upd(i, "c", e.target.value)} inputMode="numeric" /></label>
            <label style={{ flex: 1 }}>High school<input value={r.h} onChange={(e) => upd(i, "h", e.target.value)} inputMode="numeric" /></label>
          </div>
        ))}
      </section>
      <section className="panel">
        <h2>Result</h2>
        <table className="rt"><thead><tr><th>Treatment</th><th>College %</th><th>HS %</th><th>Overall %</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><td>{r.name || "—"}</td><td>{fmt(pct(num(r.c), tc), 1)}</td><td>{fmt(pct(num(r.h), th), 1)}</td><td>{fmt(pct((num(r.c) || 0) + (num(r.h) || 0), tc + th), 1)}</td></tr>
            ))}
          </tbody>
        </table>
        <code className="payload">percentage = count ÷ respondents × 100 · overall = (college + high school) ÷ (both totals) × 100</code>
      </section>
    </div>
    <ComputationView doc={consumerDoc(college, hs, rows)} />
    </>
  );
}

/* ---------- Aerobic plate count ---------- */
function PlateCount() {
  const [colonies, setColonies] = useState("50");
  const [dil, setDil] = useState("3");
  const [vol, setVol] = useState("0.1");
  const v = cfuPerMl(num(colonies), num(dil), num(vol));
  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Input</h2>
        <label>Colonies counted<input value={colonies} onChange={(e) => setColonies(e.target.value)} inputMode="numeric" />
          <small>Use plates in the countable range (usually 25–250).</small></label>
        <label>Dilution (10⁻ˣ), enter x<input value={dil} onChange={(e) => setDil(e.target.value)} inputMode="numeric" /></label>
        <label>Volume plated (mL)<input value={vol} onChange={(e) => setVol(e.target.value)} inputMode="decimal" /></label>
      </section>
      <section className="panel">
        <h2>Result</h2>
        <p style={{ fontSize: "1.4rem", margin: "0 0 8px" }}><strong>{Number.isFinite(v) ? v.toExponential(2) : "—"}</strong> CFU/mL</p>
        {Number.isFinite(v) && <p className="muted">{v.toLocaleString()} CFU/mL</p>}
        <code className="payload">CFU/mL = colonies × dilution factor ÷ volume plated</code>
        <p className="muted">Single-plate estimate only. Report with the laboratory’s own method and units.</p>
      </section>
    </div>
    <ComputationView doc={plateDoc(colonies, dil, vol)} />
    </>
  );
}
