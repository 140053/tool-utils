"use client";

import { useState } from "react";
import {
  changeCase, convertType, dropColumns, dropDuplicates, dropMissingRows, fillMissing, removeOutliers, renameColumn, trimText,
  type CaseMode, type FillMethod,
} from "@/lib/data-clean";
import { getCol, type Dataset } from "@/lib/data-core";
import ColumnTable from "./ColumnTable";
import { keepValid, pickValid } from "./helpers";
import { CheckList, Field, NameSelect, NumberField, Section, colNames } from "./ui";
import type { RunOp } from "./types";

export default function CleanTab({ ds, onOp, busy }: { ds: Dataset; onOp: RunOp; busy: boolean }) {
  const all = colNames(ds, "any");
  const nums = colNames(ds, "number");
  const texts = colNames(ds, "text");

  const [dropSel, setDropSel] = useState<string[] | null>(null);
  const [fillCol, setFillCol] = useState("");
  const [fillMethod, setFillMethod] = useState<FillMethod>("median");
  const [fillConst, setFillConst] = useState("");
  const [outCol, setOutCol] = useState("");
  const [outMethod, setOutMethod] = useState<"iqr" | "z">("iqr");
  const [outK, setOutK] = useState("1.5");
  const [typeCol, setTypeCol] = useState("");
  const [typeTo, setTypeTo] = useState<"number" | "text">("number");
  const [caseCol, setCaseCol] = useState("");
  const [caseMode, setCaseMode] = useState<CaseMode>("lower");
  const [renCol, setRenCol] = useState("");
  const [renTo, setRenTo] = useState("");
  const [rmSel, setRmSel] = useState<string[] | null>(null);

  const dropRows = keepValid(dropSel, all, []);
  const fc = pickValid(fillCol, all);
  const fillIsText = getCol(ds, fc)?.type === "text";
  // Mean and median only make sense for numbers; fall back to a method that works for the column.
  const fm: FillMethod = fillIsText && (fillMethod === "mean" || fillMethod === "median") ? "mode" : fillMethod;
  const oc = pickValid(outCol, nums);
  const tc = pickValid(typeCol, all);
  const cc = pickValid(caseCol, texts);
  const rc = pickValid(renCol, all);
  const removeCols = keepValid(rmSel, all, []);
  const k = Number(outK);

  return (
    <div className="grid">
      <div className="panel" data-tour="data-controls">
        <Section title="Duplicates and spaces">
          <div className="actions">
            <button onClick={() => onOp("Removing duplicate rows…", dropDuplicates)} disabled={busy}>Remove duplicate rows</button>
            <button onClick={() => onOp("Trimming spaces…", trimText)} disabled={busy}>Trim spaces in text</button>
          </div>
          <p className="muted small">Duplicates are rows that match another row in every column. The first copy is kept.</p>
        </Section>

        <Section title="Missing values">
          <NameSelect label="Fill missing values in" names={all} value={fc} onChange={setFillCol} />
          <div className="two">
            <Field label="Fill with">
              <select value={fm} onChange={(e) => setFillMethod(e.target.value as FillMethod)}>
                {!fillIsText && <option value="mean">Mean</option>}
                {!fillIsText && <option value="median">Median</option>}
                <option value="mode">Most common value</option>
                <option value="constant">A value I type</option>
              </select>
            </Field>
            {fm === "constant" && (
              <Field label="Value">
                <input type="text" value={fillConst} onChange={(e) => setFillConst(e.target.value)} />
              </Field>
            )}
          </div>
          <div className="actions">
            <button onClick={() => onOp("Filling missing values…", (d) => fillMissing(d, fc, fm, fillConst))} disabled={busy || !fc}>
              Fill missing values
            </button>
          </div>
          <p className="muted small">Filling with the mean or median keeps every row but shrinks the spread of the column. Use it sparingly.</p>

          <CheckList
            label="Remove rows that have a missing value in"
            names={all}
            selected={dropRows}
            onChange={setDropSel}
            hint="A row is removed if it is empty in any selected column."
          />
          <div className="actions">
            <button onClick={() => onOp("Removing rows…", (d) => dropMissingRows(d, dropRows))} disabled={busy || dropRows.length === 0}>
              Remove rows
            </button>
          </div>
        </Section>

        <Section title="Outliers">
          <NameSelect label="Column" names={nums} value={oc} onChange={setOutCol} />
          <div className="two">
            <Field label="Rule">
              <select
                value={outMethod}
                onChange={(e) => {
                  const m = e.target.value as "iqr" | "z";
                  setOutMethod(m);
                  setOutK(m === "iqr" ? "1.5" : "3");
                }}
              >
                <option value="iqr">Beyond k × IQR from the quartiles</option>
                <option value="z">More than k standard deviations from the mean</option>
              </select>
            </Field>
            <NumberField label="k" value={outK} onChange={setOutK} min={0.1} step={0.1} />
          </div>
          <div className="actions">
            <button onClick={() => onOp("Removing outliers…", (d) => removeOutliers(d, oc, outMethod, k))} disabled={busy || !oc || !(k > 0)}>
              Remove outlier rows
            </button>
          </div>
          <p className="muted small">
            This deletes whole rows. Look at a box plot first under Charts, and remove only values you can show are errors.
          </p>
        </Section>

        <Section title="Types, text and column names">
          <div className="two">
            <NameSelect label="Convert column" names={all} value={tc} onChange={setTypeCol} />
            <Field label="To">
              <select value={typeTo} onChange={(e) => setTypeTo(e.target.value as "number" | "text")}>
                <option value="number">Number</option>
                <option value="text">Text</option>
              </select>
            </Field>
          </div>
          <div className="actions">
            <button onClick={() => onOp("Converting column…", (d) => convertType(d, tc, typeTo))} disabled={busy || !tc}>Convert type</button>
          </div>
          <p className="muted small">Text to number removes commas, spaces, currency signs ($ € £ ₱) and a trailing %, and reads (12) as −12. Values that still are not numbers become missing.</p>

          <div className="two">
            <NameSelect label="Change case of" names={texts} value={cc} onChange={setCaseCol} />
            <Field label="To">
              <select value={caseMode} onChange={(e) => setCaseMode(e.target.value as CaseMode)}>
                <option value="lower">lower case</option>
                <option value="upper">UPPER CASE</option>
                <option value="title">Title Case</option>
              </select>
            </Field>
          </div>
          <div className="actions">
            <button onClick={() => onOp("Changing case…", (d) => changeCase(d, cc, caseMode))} disabled={busy || !cc}>Change case</button>
          </div>

          <div className="two">
            <NameSelect label="Rename column" names={all} value={rc} onChange={setRenCol} />
            <Field label="New name">
              <input type="text" value={renTo} onChange={(e) => setRenTo(e.target.value)} />
            </Field>
          </div>
          <div className="actions">
            <button onClick={() => onOp("Renaming column…", (d) => renameColumn(d, rc, renTo))} disabled={busy || !rc || !renTo.trim()}>Rename</button>
          </div>

          <CheckList label="Remove columns" names={all} selected={removeCols} onChange={setRmSel} />
          <div className="actions">
            <button onClick={() => onOp("Removing columns…", (d) => dropColumns(d, removeCols))} disabled={busy || removeCols.length === 0}>
              Remove columns
            </button>
          </div>
        </Section>
      </div>

      <div className="panel" data-tour="data-results">
        <h2>Column health</h2>
        <p className="muted small">Check this table before and after each step. Every step can be undone from the bar above.</p>
        <ColumnTable ds={ds} />
      </div>
    </div>
  );
}
