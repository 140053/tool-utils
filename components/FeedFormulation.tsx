"use client";

import { useState } from "react";
import ComputationView from "@/components/ComputationView";
import { pearsonDoc, trialDoc } from "@/lib/computation";
import SliderField from "@/components/SliderField";
import { balanceTo100, blendNutrient, checkTarget, normalize, pearsonSquare, type Status } from "@/lib/feed-formulation";

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const fmt = (v: number, d = 2) => (Number.isFinite(v) ? v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");

type Method = "pearson" | "trial";

export default function FeedFormulation() {
  const [method, setMethod] = useState<Method>("pearson");
  return (
    <div>
      <div className="seg" role="group" aria-label="Formulation method">
        <button className={method === "pearson" ? "active" : ""} onClick={() => setMethod("pearson")}>Pearson Square</button>
        <button className={method === "trial" ? "active" : ""} onClick={() => setMethod("trial")}>Trial-and-Error</button>
      </div>
      <p className="muted" style={{ marginBottom: 16 }}>
        {method === "pearson"
          ? "Balance one nutrient (usually crude protein or energy) between two feeds or feed groups. Quick by hand, but only one nutrient at a time."
          : "Set inclusion percentages, see the resulting nutrient levels against your targets, and adjust until they line up. Handles many ingredients and nutrients."}
      </p>
      {method === "pearson" ? <Pearson /> : <TrialAndError />}
    </div>
  );
}

/* ---------------- Pearson square ---------------- */
const PEARSON_NUTRIENTS = [
  { id: "cp", label: "Crude protein (CP) %", unit: "%", max: 100, step: 0.5 },
  { id: "me", label: "Metabolizable energy (ME) kcal/kg", unit: "kcal/kg", max: 5000, step: 10 },
  { id: "cf", label: "Crude fiber (CF) %", unit: "%", max: 100, step: 0.5 },
  { id: "ca", label: "Calcium (Ca) %", unit: "%", max: 40, step: 0.05 },
  { id: "p", label: "Phosphorus (P) %", unit: "%", max: 40, step: 0.05 },
] as const;
type PNId = (typeof PEARSON_NUTRIENTS)[number]["id"];

function Pearson() {
  const [nid, setNid] = useState<PNId>("cp");
  const pn = PEARSON_NUTRIENTS.find((n) => n.id === nid)!;
  const nutrient = pn.label;
  const [a, setA] = useState({ name: "Maize", v: "9" });
  const [b, setB] = useState({ name: "Groundnut cake", v: "45" });
  const [target, setTarget] = useState("20");
  const [batch, setBatch] = useState("100");

  const av = num(a.v), bv = num(b.v), tv = num(target);
  // low-nutrient feed sits on top, as in the usual diagram
  const aLow = !(av > bv);
  const low = aLow ? a : b, high = aLow ? b : a;
  const res = pearsonSquare(Math.min(av, bv), Math.max(av, bv), tv);
  const ok = typeof res !== "string";
  const kg = num(batch);

  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Input</h2>
        <label>Nutrient being balanced
          <select value={nid} onChange={(e) => setNid(e.target.value as PNId)}>
            {PEARSON_NUTRIENTS.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
        </label>
        <label>Feed 1 name<input value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} /></label>
        <SliderField label={`${a.name || "Feed 1"} level`} unit={pn.unit} value={a.v} onChange={(v) => setA({ ...a, v })} min={0} max={pn.max} step={pn.step} />
        <label>Feed 2 name<input value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} /></label>
        <SliderField label={`${b.name || "Feed 2"} level`} unit={pn.unit} value={b.v} onChange={(v) => setB({ ...b, v })} min={0} max={pn.max} step={pn.step} />
        <SliderField label="Target level of the mix" unit={pn.unit} value={target} onChange={setTarget} min={0} max={pn.max} step={pn.step}
          hint="Must fall between the two feed levels." />
        <SliderField label="Batch size" unit="kg" value={batch} onChange={setBatch} min={1} max={1000} step={1} hint="Optional — used for the kg column." />
        <code className="payload">parts of low feed = high − target · parts of high feed = target − low · % = parts ÷ total parts × 100</code>
        <p className="muted">A “feed” can be a group: blend those ingredients first and use that blend’s nutrient level.</p>
      </section>

      <section className="panel">
        <h2>Result</h2>
        {!ok ? <p className="muted error">{res}</p> : (
          <>
            <svg viewBox="0 0 380 230" role="img" aria-label="Pearson square" style={{ width: "100%", maxWidth: 380, height: "auto", color: "var(--text)" }}>
              <line x1="95" y1="45" x2="285" y2="185" stroke="var(--muted)" strokeWidth="1.5" />
              <line x1="95" y1="185" x2="285" y2="45" stroke="var(--muted)" strokeWidth="1.5" />
              <rect x="150" y="88" width="80" height="54" rx="8" fill="var(--panel)" stroke="var(--accent)" strokeWidth="2" />
              <text x="190" y="110" textAnchor="middle" fontSize="11" fill="var(--muted)">target</text>
              <text x="190" y="131" textAnchor="middle" fontSize="18" fontWeight="700" fill="currentColor">{fmt(tv, 2).replace(/\.00$/, "")}</text>
              <text x="12" y="38" fontSize="12" fill="var(--muted)">{low.name || "Low feed"}</text>
              <text x="12" y="58" fontSize="18" fontWeight="700" fill="currentColor">{fmt(num(low.v), 2).replace(/\.00$/, "")}</text>
              <text x="12" y="178" fontSize="12" fill="var(--muted)">{high.name || "High feed"}</text>
              <text x="12" y="198" fontSize="18" fontWeight="700" fill="currentColor">{fmt(num(high.v), 2).replace(/\.00$/, "")}</text>
              <text x="368" y="58" textAnchor="end" fontSize="18" fontWeight="700" fill="var(--accent)">{fmt(res.partsLow, 2).replace(/\.00$/, "")}</text>
              <text x="368" y="38" textAnchor="end" fontSize="11" fill="var(--muted)">parts {low.name || "low"}</text>
              <text x="368" y="198" textAnchor="end" fontSize="18" fontWeight="700" fill="var(--accent)">{fmt(res.partsHigh, 2).replace(/\.00$/, "")}</text>
              <text x="368" y="178" textAnchor="end" fontSize="11" fill="var(--muted)">parts {high.name || "high"}</text>
            </svg>
            <table className="rt">
              <thead><tr><th>Feed</th><th>Parts</th><th>%</th>{kg > 0 && <th>kg</th>}</tr></thead>
              <tbody>
                <tr><td>{low.name || "Low feed"}</td><td>{fmt(res.partsLow)}</td><td>{fmt(res.pctLow)}</td>{kg > 0 && <td>{fmt((res.pctLow / 100) * kg)}</td>}</tr>
                <tr><td>{high.name || "High feed"}</td><td>{fmt(res.partsHigh)}</td><td>{fmt(res.pctHigh)}</td>{kg > 0 && <td>{fmt((res.pctHigh / 100) * kg)}</td>}</tr>
                <tr className="total"><td>Total</td><td>{fmt(res.totalParts)}</td><td>100.00</td>{kg > 0 && <td>{fmt(kg)}</td>}</tr>
              </tbody>
            </table>
            <p className="muted">
              Check: ({fmt(res.pctLow)}% × {low.v}) + ({fmt(res.pctHigh)}% × {high.v}) ÷ 100 = {fmt((res.pctLow * num(low.v) + res.pctHigh * num(high.v)) / 100)} {nutrient ? `(${nutrient})` : ""}
            </p>
          </>
        )}
      </section>
    </div>
    <ComputationView doc={pearsonDoc(nutrient, a, b, target, batch)} />
    </>
  );
}

/* ---------------- Trial-and-error ---------------- */
const NUTRIENTS = [
  { id: "cp", label: "CP %" },
  { id: "me", label: "ME kcal/kg" },
  { id: "cf", label: "CF %" },
  { id: "ca", label: "Ca %" },
  { id: "p", label: "P %" },
] as const;
type NId = (typeof NUTRIENTS)[number]["id"];
type Vals = Record<NId, string>;
const blank = (): Vals => ({ cp: "", me: "", cf: "", ca: "", p: "" });

interface Row { name: string; inc: string; price: string; v: Vals }

const STATUS_LABEL: Record<Status, string> = { ok: "✓ OK", low: "▼ Low", high: "▲ High", "n/a": "" };

function TrialAndError() {
  const [rows, setRows] = useState<Row[]>([
    { name: "Maize", inc: "69.44", price: "", v: { ...blank(), cp: "9" } },
    { name: "Groundnut cake", inc: "30.56", price: "", v: { ...blank(), cp: "45" } },
  ]);
  const [min, setMin] = useState<Vals>({ ...blank(), cp: "20" });
  const [max, setMax] = useState<Vals>(blank());
  const [batch, setBatch] = useState("100");
  const [lock, setLock] = useState(true);

  const upd = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const updV = (i: number, id: NId, val: string) => upd(i, { v: { ...rows[i].v, [id]: val } });

  const incs = rows.map((r) => num(r.inc));
  const total = incs.reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0);
  const kg = num(batch);
  const costPerKg = rows.reduce((a, r, i) => a + (Number.isFinite(num(r.price)) && Number.isFinite(incs[i]) ? (num(r.price) * incs[i]) / 100 : 0), 0);
  const priced = rows.every((r, i) => !Number.isFinite(incs[i]) || incs[i] === 0 || Number.isFinite(num(r.price)));

  const blend = (id: NId) => blendNutrient(incs, rows.map((r) => num(r.v[id])));

  // Slider/number edits to inclusion. With "keep total at 100%" the other ingredients rescale to compensate.
  const setInclusion = (i: number, v: string) => {
    const n = num(v);
    if (!lock || !Number.isFinite(n) || rows.length < 2) return upd(i, { inc: v });
    const balanced = balanceTo100(incs, i, n);
    setRows(rows.map((r, j) => (j === i ? { ...r, inc: v } : { ...r, inc: String(balanced[j]) })));
  };

  const doNormalize = () => {
    const n = normalize(incs);
    setRows(rows.map((r, i) => ({ ...r, inc: Number.isFinite(n[i]) ? String(Math.round(n[i] * 100) / 100) : r.inc })));
  };

  return (
    <>
    <div>
      <section className="panel">
        <h2>Ration</h2>
        <div className="scroll-x">
          <table className="rt feed">
            <thead>
              <tr>
                <th>Ingredient</th><th>Incl. %</th><th>₱/kg</th>
                {NUTRIENTS.map((n) => <th key={n.id}>{n.label}</th>)}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td><input aria-label="Ingredient" value={r.name} onChange={(e) => upd(i, { name: e.target.value })} /></td>
                  <td>
                    <SliderField
                      compact
                      ariaLabel={`${r.name || "Ingredient"} inclusion %`}
                      value={r.inc}
                      min={0} max={100} step={0.5}
                      onChange={(v) => setInclusion(i, v)}
                    />
                  </td>
                  <td><input aria-label="Price per kg" value={r.price} onChange={(e) => upd(i, { price: e.target.value })} inputMode="decimal" /></td>
                  {NUTRIENTS.map((n) => (
                    <td key={n.id}><input aria-label={`${r.name || "Ingredient"} ${n.label}`} value={r.v[n.id]} onChange={(e) => updV(i, n.id, e.target.value)} inputMode="decimal" /></td>
                  ))}
                  <td><button className="ghost icon-btn" aria-label={`Remove ${r.name || "ingredient"}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button></td>
                </tr>
              ))}
              <tr className="total">
                <td>Total / blend</td>
                <td className={Math.abs(total - 100) > 0.005 ? "error" : ""}>{fmt(total)}</td>
                <td>{priced ? fmt(costPerKg) : "—"}</td>
                {NUTRIENTS.map((n) => <td key={n.id}>{fmt(blend(n.id), n.id === "me" ? 0 : 2)}</td>)}
                <td></td>
              </tr>
              <tr>
                <td>Target min</td><td></td><td></td>
                {NUTRIENTS.map((n) => <td key={n.id}><input aria-label={`${n.label} minimum`} value={min[n.id]} onChange={(e) => setMin({ ...min, [n.id]: e.target.value })} inputMode="decimal" /></td>)}
                <td></td>
              </tr>
              <tr>
                <td>Target max</td><td></td><td></td>
                {NUTRIENTS.map((n) => <td key={n.id}><input aria-label={`${n.label} maximum`} value={max[n.id]} onChange={(e) => setMax({ ...max, [n.id]: e.target.value })} inputMode="decimal" /></td>)}
                <td></td>
              </tr>
              <tr className="total">
                <td>Status</td><td></td><td></td>
                {NUTRIENTS.map((n) => {
                  const s = checkTarget(blend(n.id), num(min[n.id]), num(max[n.id]));
                  return <td key={n.id} className={s === "ok" ? "ok" : s === "n/a" ? "" : "error"}>{STATUS_LABEL[s]}</td>;
                })}
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
        {Math.abs(total - 100) > 0.005 && <p className="error">Inclusion adds up to {fmt(total)}%, not 100%.</p>}
        <label className="check" style={{ marginTop: 12 }}>
          <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
          Keep total at 100% — moving one slider rescales the other ingredients
        </label>
        <div className="actions">
          <button className="ghost" onClick={() => setRows([...rows, { name: "", inc: "", price: "", v: blank() }])}>+ Add ingredient</button>
          <button className="ghost" onClick={doNormalize}>Normalize to 100%</button>
        </div>
        <p className="muted">
          Leave a target blank for no limit. A blend value shows “—” until every ingredient you use has that nutrient filled in.
          Enter nutrient values from your own feed composition table.
        </p>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <h2>Batch</h2>
        <div style={{ maxWidth: 360 }}>
          <SliderField label="Batch size" unit="kg" value={batch} onChange={setBatch} min={1} max={1000} step={1} />
        </div>
        {kg > 0 && (
          <table className="rt">
            <thead><tr><th>Ingredient</th><th>kg</th>{priced && <th>Cost (₱)</th>}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.name || "—"}</td>
                  <td>{fmt((incs[i] / 100) * kg)}</td>
                  {priced && <td>{fmt((incs[i] / 100) * kg * num(r.price))}</td>}
                </tr>
              ))}
              <tr className="total"><td>Total</td><td>{fmt((total / 100) * kg)}</td>{priced && <td>{fmt(costPerKg * kg)}</td>}</tr>
            </tbody>
          </table>
        )}
        <code className="payload">blend nutrient = Σ(inclusion % × ingredient nutrient) ÷ 100 · kg = inclusion % ÷ 100 × batch kg</code>
      </section>
    </div>
    <ComputationView doc={trialDoc(rows, NUTRIENTS, min, max, batch)} />
    </>
  );
}
