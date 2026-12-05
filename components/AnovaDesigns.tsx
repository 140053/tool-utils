"use client";

import { useMemo, useState, type ReactNode } from "react";
import ComputationView from "@/components/ComputationView";
import { designDoc } from "@/lib/computation";
import {
  anovaFactorial, anovaLatin, anovaRcbd, parseLong, parseMatrix, parseWordGrid, type DesignResult,
} from "@/lib/research-stats";

type Design = "crd" | "rcbd" | "latin" | "factorial";

const DESIGNS: { id: Design; label: string; when: string }[] = [
  { id: "crd", label: "CRD", when: "Completely Randomized Design — units assigned to treatments at random, no blocking. Best when units are homogeneous (lab samples, greenhouse pots)." },
  { id: "rcbd", label: "RCBD", when: "Randomized Complete Block Design — units grouped into blocks, every treatment appears once per block. Use with one known source of variation (field slope, soil gradient, day of testing)." },
  { id: "latin", label: "Latin Square", when: "Controls two blocking factors (rows and columns); each treatment appears once per row and once per column. Needs equal rows, columns and treatments." },
  { id: "factorial", label: "Factorial", when: "Tests two factors at once, plus their interaction, to see whether the factors work together differently than expected." },
];

const fmt = (v: number | undefined, d = 2) =>
  v === undefined || !Number.isFinite(v) ? "" : v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });

export default function AnovaDesigns({ crd }: { crd: ReactNode }) {
  const [design, setDesign] = useState<Design>("rcbd");
  const info = DESIGNS.find((d) => d.id === design)!;
  return (
    <div>
      <div className="seg" role="group" aria-label="Experimental design">
        {DESIGNS.map((d) => (
          <button key={d.id} className={design === d.id ? "active" : ""} onClick={() => setDesign(d.id)}>{d.label}</button>
        ))}
      </div>
      <p className="muted" style={{ marginBottom: 16 }}>{info.when}</p>
      {design === "crd" && crd}
      {design === "rcbd" && <Rcbd />}
      {design === "latin" && <Latin />}
      {design === "factorial" && <Factorial />}
    </div>
  );
}

function Result({ res, error }: { res: DesignResult | null; error?: string }) {
  if (!res) return <p className="muted error">{error ?? "Enter data to see results."}</p>;
  return (
    <>
      <table className="rt">
        <thead><tr><th>Source</th><th>df</th><th>SS</th><th>MS</th><th>F</th><th>F 5%</th><th>F 1%</th><th></th></tr></thead>
        <tbody>
          {res.rows.map((r) => (
            <tr key={r.source} className={r.source === "Total" ? "total" : ""}>
              <td>{r.source}</td><td>{r.df}</td><td>{fmt(r.ss)}</td><td>{fmt(r.ms)}</td>
              <td>{fmt(r.f)}</td><td>{fmt(r.f05)}</td><td>{fmt(r.f01)}</td>
              <td>{r.sig === undefined ? "" : r.sig === "ns" ? "ns" : r.sig === "1%" ? "**" : "*"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">* significant at 5% · ** significant at 1% · ns not significant</p>
      <p className="muted">Grand mean = {fmt(res.grandMean)} · N = {res.N} · CV = {fmt(res.cv)}%</p>
      {res.rows.some((r) => r.p !== undefined) && (
        <p className="muted">
          p-values: {res.rows.filter((r) => r.p !== undefined).map((r) => `${r.source} ${r.p! < 0.0001 ? "<0.0001" : fmt(r.p, 4)}`).join(" · ")}
        </p>
      )}
      {res.means.map((m) => (
        <div key={m.title}>
          <h2>{m.title}</h2>
          <table className="rt"><tbody>{m.items.map((it) => <tr key={it.name}><td>{it.name}</td><td>{fmt(it.mean)}</td></tr>)}</tbody></table>
        </div>
      ))}
      <p className="muted">A significant F says at least one mean differs; follow with a multiple-range test to find which (DMRT is not available yet).</p>
    </>
  );
}

/* ---------------- RCBD ---------------- */
const RCBD_SAMPLE = "12 15 14\n14 18 17\n11 14 15\n13 17 16";

function Rcbd() {
  const [text, setText] = useState("");
  const [trt, setTrt] = useState("");
  const { res, error } = useMemo<{ res: DesignResult | null; error?: string }>(() => {
    const { rows, error } = parseMatrix(text);
    if (error) return { res: null, error };
    const r = anovaRcbd(rows, trt.split(/[,;\n]+/).map((s) => s.trim()));
    return typeof r === "string" ? { res: null, error: r } : { res: r };
  }, [text, trt]);
  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Input</h2>
        <label>Treatment names (comma separated, optional)<input value={trt} onChange={(e) => setTrt(e.target.value)} placeholder="T1, T2, T3" /></label>
        <label>
          Values — one block per row, one treatment per column
          <textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder={RCBD_SAMPLE} />
          <small>Exactly one value per block × treatment. Paste from Excel or separate with spaces, tabs or commas.</small>
        </label>
        <div className="actions"><button className="ghost" onClick={() => { setText(RCBD_SAMPLE); setTrt("T1, T2, T3"); }}>Load sample (illustrative numbers)</button></div>
        <code className="payload">SSt = ΣTj²/b − CF · SSb = ΣBi²/t − CF · SSe = SStot − SSt − SSb · df error = (t−1)(b−1)</code>
      </section>
      <section className="panel"><h2>Result (RCBD)</h2><Result res={res} error={error} /></section>
    </div>
    <ComputationView doc={designDoc(res, "rcbd")} />
    </>
  );
}

/* ---------------- Latin square ---------------- */
const LS_VALUES = "12 14 18 20\n15 17 21 13\n19 22 11 16\n23 10 15 18";
const LS_LABELS = "A B C D\nB C D A\nC D A B\nD A B C";

function Latin() {
  const [vals, setVals] = useState("");
  const [labels, setLabels] = useState("");
  const { res, error } = useMemo<{ res: DesignResult | null; error?: string }>(() => {
    const { rows, error } = parseMatrix(vals);
    if (error) return { res: null, error };
    const grid = parseWordGrid(labels);
    if (!grid.length) return { res: null, error: "Enter the treatment layout." };
    const r = anovaLatin(rows, grid);
    return typeof r === "string" ? { res: null, error: r } : { res: r };
  }, [vals, labels]);
  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Input</h2>
        <label>
          Values (n × n grid)
          <textarea rows={6} value={vals} onChange={(e) => setVals(e.target.value)} spellCheck={false} placeholder={LS_VALUES} />
        </label>
        <label>
          Treatment layout (same shape, e.g. letters)
          <textarea rows={6} value={labels} onChange={(e) => setLabels(e.target.value)} spellCheck={false} placeholder={LS_LABELS} />
          <small>Each treatment must appear exactly once in every row and every column.</small>
        </label>
        <div className="actions"><button className="ghost" onClick={() => { setVals(LS_VALUES); setLabels(LS_LABELS); }}>Load sample (illustrative numbers)</button></div>
        <code className="payload">SS for rows, columns, treatments = Σ(total²)/n − CF · df error = (n−1)(n−2)</code>
      </section>
      <section className="panel"><h2>Result (Latin Square)</h2><Result res={res} error={error} /></section>
    </div>
    <ComputationView doc={designDoc(res, "latin")} />
    </>
  );
}

/* ---------------- Factorial ---------------- */
const FA_SAMPLE = "Variety Fertilizer Yield\nV1 F1 20\nV1 F1 22\nV1 F1 21\nV1 F2 25\nV1 F2 27\nV1 F2 26\nV2 F1 18\nV2 F1 19\nV2 F1 17\nV2 F2 30\nV2 F2 31\nV2 F2 29";

function Factorial() {
  const [text, setText] = useState("");
  const { res, error } = useMemo<{ res: DesignResult | null; error?: string }>(() => {
    const p = parseLong(text);
    if (p.error) return { res: null, error: p.error };
    const r = anovaFactorial(p.obs, p.header?.[0] ?? "A", p.header?.[1] ?? "B");
    return typeof r === "string" ? { res: null, error: r } : { res: r };
  }, [text]);
  return (
    <>
    <div className="grid">
      <section className="panel">
        <h2>Input</h2>
        <label>
          One observation per line: factor A, factor B, value
          <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder={FA_SAMPLE} />
          <small>
            An optional header line names the factors. Level names can’t contain spaces. Every A × B combination needs the same number of
            replicates (at least 2).
          </small>
        </label>
        <div className="actions"><button className="ghost" onClick={() => setText(FA_SAMPLE)}>Load sample (illustrative numbers)</button></div>
        <code className="payload">SSAB = Σ(cell²)/r − CF − SSA − SSB · df error = ab(r−1)</code>
      </section>
      <section className="panel"><h2>Result (Two-factor factorial, CRD)</h2><Result res={res} error={error} /></section>
    </div>
    <ComputationView doc={designDoc(res, "factorial")} />
    </>
  );
}
