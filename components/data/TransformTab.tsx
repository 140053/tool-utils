"use client";

import { useMemo, useState } from "react";
import type { Dataset } from "@/lib/data-core";
import {
  FILTER_OPS, UNARY_LABEL, applyUnary, binColumn, deriveColumn, filterRows, oneHot, sampleRows, sortRows,
  type ArithOp, type FilterOp, type Operand, type UnaryKind,
} from "@/lib/data-transform";
import { keepValid, levelCols, pickValid } from "./helpers";
import type { RunOp } from "./types";
import { Check, CheckList, DataPreview, Field, NameSelect, NumberField, Section, colNames } from "./ui";

type OperandState = { kind: "col" | "value"; col: string; value: string };

function OperandInput({ label, names, state, onChange }: { label: string; names: string[]; state: OperandState; onChange: (s: OperandState) => void }) {
  const col = pickValid(state.col, names);
  return (
    <div className="two">
      <Field label={`${label}: use`}>
        <select value={state.kind} onChange={(e) => onChange({ ...state, kind: e.target.value as "col" | "value" })}>
          <option value="col">A column</option>
          <option value="value">A number</option>
        </select>
      </Field>
      {state.kind === "col" ? (
        <NameSelect label={label} names={names} value={col} onChange={(c) => onChange({ ...state, col: c })} />
      ) : (
        <NumberField label={label} value={state.value} onChange={(v) => onChange({ ...state, value: v })} step="any" />
      )}
    </div>
  );
}

const toOperand = (s: OperandState, names: string[]): Operand | null =>
  s.kind === "col" ? { col: pickValid(s.col, names) } : s.value.trim() !== "" && Number.isFinite(Number(s.value)) ? { value: Number(s.value) } : null;

export default function TransformTab({ ds, onOp, busy }: { ds: Dataset; onOp: RunOp; busy: boolean }) {
  const all = colNames(ds, "any");
  const nums = colNames(ds, "number");
  const cats = useMemo(() => levelCols(ds, 2, 30, "any").map((c) => c.name), [ds]);

  const [uSel, setUSel] = useState<string[] | null>(null);
  const [uKind, setUKind] = useState<UnaryKind>("zscore");
  const [uReplace, setUReplace] = useState(false);
  const [ohCol, setOhCol] = useState("");
  const [ohDrop, setOhDrop] = useState(true);
  const [binCol, setBinCol] = useState("");
  const [bins, setBins] = useState("4");
  const [binMethod, setBinMethod] = useState<"width" | "quantile">("quantile");
  const [newName, setNewName] = useState("");
  const [opA, setOpA] = useState<OperandState>({ kind: "col", col: "", value: "1" });
  const [opB, setOpB] = useState<OperandState>({ kind: "value", col: "", value: "2" });
  const [arith, setArith] = useState<ArithOp>("×");
  const [fCol, setFCol] = useState("");
  const [fOp, setFOp] = useState<FilterOp>(">");
  const [fVal, setFVal] = useState("");
  const [sCol, setSCol] = useState("");
  const [sDesc, setSDesc] = useState(false);
  const [nSample, setNSample] = useState("1000");
  const [seed, setSeed] = useState("1");

  const uCols = keepValid(uSel, nums, []);
  const oh = pickValid(ohCol, cats);
  const bc = pickValid(binCol, nums);
  const fc = pickValid(fCol, all);
  const sc = pickValid(sCol, all);
  const a = toOperand(opA, nums);
  const b = toOperand(opB, nums);
  const needsValue = fOp !== "is missing" && fOp !== "is not missing";

  return (
    <div className="grid">
      <div className="panel" data-tour="data-controls">
        <Section title="Rescale or transform numbers">
          <CheckList label="Columns" names={nums} selected={uCols} onChange={setUSel} />
          <Field label="Function">
            <select value={uKind} onChange={(e) => setUKind(e.target.value as UnaryKind)}>
              {(Object.keys(UNARY_LABEL) as UnaryKind[]).map((k) => <option key={k} value={k}>{UNARY_LABEL[k]}</option>)}
            </select>
          </Field>
          <Check label="Replace the original columns" checked={uReplace} onChange={setUReplace} hint="Unticked, new columns are added and the originals stay." />
          <div className="actions">
            <button onClick={() => onOp("Transforming…", (d) => applyUnary(d, uCols, uKind, uReplace))} disabled={busy || uCols.length === 0}>Apply</button>
          </div>
          <p className="muted small">Logs and square roots need positive values. Values the function cannot handle become missing, and the step log says how many.</p>
        </Section>

        <Section title="Turn categories into 0/1 columns">
          <NameSelect label="Column" names={cats} value={oh} onChange={setOhCol} hint="Columns with 2 to 30 distinct values." />
          <Check label="Leave out the first category" checked={ohDrop} onChange={setOhDrop} hint="Recommended before regression, so the new columns are not perfectly redundant." />
          <div className="actions">
            <button onClick={() => onOp("Encoding categories…", (d) => oneHot(d, oh, ohDrop))} disabled={busy || !oh}>Create 0/1 columns</button>
          </div>
        </Section>

        <Section title="Group a number into bins">
          <div className="two">
            <NameSelect label="Column" names={nums} value={bc} onChange={setBinCol} />
            <NumberField label="Number of bins" value={bins} onChange={setBins} min={2} max={50} step={1} />
          </div>
          <Field label="Bin edges">
            <select value={binMethod} onChange={(e) => setBinMethod(e.target.value as "width" | "quantile")}>
              <option value="quantile">Equal counts (quantiles)</option>
              <option value="width">Equal width</option>
            </select>
          </Field>
          <div className="actions">
            <button onClick={() => onOp("Binning…", (d) => binColumn(d, bc, Math.round(Number(bins)), binMethod))} disabled={busy || !bc || !(Number(bins) >= 2)}>Add bin column</button>
          </div>
        </Section>

        <Section title="Calculate a new column">
          <Field label="New column name">
            <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} />
          </Field>
          <OperandInput label="First value" names={nums} state={opA} onChange={setOpA} />
          <Field label="Operation">
            <select value={arith} onChange={(e) => setArith(e.target.value as ArithOp)}>
              <option value="+">+ add</option>
              <option value="−">− subtract</option>
              <option value="×">× multiply</option>
              <option value="÷">÷ divide</option>
            </select>
          </Field>
          <OperandInput label="Second value" names={nums} state={opB} onChange={setOpB} />
          <div className="actions">
            <button
              onClick={() => a && b && onOp("Calculating column…", (d) => deriveColumn(d, newName.trim(), a, arith, b))}
              disabled={busy || !newName.trim() || !a || !b}
            >
              Add column
            </button>
          </div>
          <p className="muted small">Division by zero gives a missing value.</p>
        </Section>

        <Section title="Keep rows that match">
          <div className="two">
            <NameSelect label="Column" names={all} value={fc} onChange={setFCol} />
            <Field label="Condition">
              <select value={fOp} onChange={(e) => setFOp(e.target.value as FilterOp)}>
                {FILTER_OPS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
          </div>
          {needsValue && (
            <Field label="Value">
              <input type="text" value={fVal} onChange={(e) => setFVal(e.target.value)} />
            </Field>
          )}
          <div className="actions">
            <button onClick={() => onOp("Filtering rows…", (d) => filterRows(d, fc, fOp, fVal))} disabled={busy || !fc || (needsValue && fVal === "")}>Keep matching rows</button>
          </div>
        </Section>

        <Section title="Sort or sample rows">
          <div className="two">
            <NameSelect label="Sort by" names={all} value={sc} onChange={setSCol} />
            <Field label="Order">
              <select value={sDesc ? "desc" : "asc"} onChange={(e) => setSDesc(e.target.value === "desc")}>
                <option value="asc">Smallest first</option>
                <option value="desc">Largest first</option>
              </select>
            </Field>
          </div>
          <div className="actions">
            <button onClick={() => onOp("Sorting…", (d) => sortRows(d, sc, sDesc))} disabled={busy || !sc}>Sort rows</button>
          </div>
          <div className="two">
            <NumberField label="Random sample size" value={nSample} onChange={setNSample} min={1} step={1} />
            <NumberField label="Random seed" value={seed} onChange={setSeed} step={1} hint="The same seed gives the same sample." />
          </div>
          <div className="actions">
            <button onClick={() => onOp("Sampling rows…", (d) => sampleRows(d, Math.round(Number(nSample)), Math.round(Number(seed))))} disabled={busy || !(Number(nSample) >= 1)}>
              Keep a random sample
            </button>
          </div>
        </Section>
      </div>

      <div className="panel" data-tour="data-results">
        <h2>Current data</h2>
        <p className="muted small">Each step changes the data shown here. Undo it from the bar above.</p>
        <DataPreview ds={ds} rows={12} maxCols={30} />
      </div>
    </div>
  );
}
