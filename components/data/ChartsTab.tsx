"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { barSvg, boxSvg, heatmapSvg, histogramSvg, lineSvg, scatterSvg } from "@/lib/data-charts";
import { completeRows, fmtNum, getCol, numMatrix, numbers, type Dataset } from "@/lib/data-core";
import { correlationMatrix, simpleFit, type CorrMethod } from "@/lib/data-stats";
import { keepValid, levelCols, pickValid, splitByGroup } from "./helpers";
import { Chart, Check, CheckList, Field, NameSelect, NumberField, Notice, Placeholder, colNames } from "./ui";

type Kind = "hist" | "scatter" | "line" | "bar" | "box" | "heat";

const KINDS: [Kind, string][] = [
  ["hist", "Histogram"], ["scatter", "Scatter"], ["line", "Line"], ["bar", "Bar"], ["box", "Box plot"], ["heat", "Correlation map"],
];

const HELP: Record<Kind, string> = {
  hist: "Shows how the values of one column are spread. Leave the number of bins empty for an automatic choice.",
  scatter: "Shows how two numeric columns move together. Colour the points by a category to compare groups.",
  line: "Shows a column in order, either by row number or against another numeric column. Long series are averaged to about 800 points.",
  bar: "Counts rows per category, or shows the mean of a numeric column per category with ±1 standard error bars.",
  box: "Compares the spread of a numeric column across groups. The box spans the quartiles and the line marks the median.",
  heat: "Shows the correlation between every pair of the chosen numeric columns, from −1 to +1.",
};

interface Cfg {
  kind: Kind; hCol: string; bins: string; sx: string; sy: string; sg: string; fit: boolean; lx: string; ly: string;
  bCat: string; bMeasure: string; bTop: string; xCol: string; xGroup: string; hmSel: string[]; hmMethod: CorrMethod;
}

type Built = { svg: string; alt: string; name: string } | { error: string };

function build(ds: Dataset, c: Cfg, levels: Map<string, string[]>): Built {
  const rows = (n: number) => n.toLocaleString("en-US");
  switch (c.kind) {
    case "hist": {
      const col = getCol(ds, c.hCol);
      if (!col) return { error: "Choose a numeric column." };
      const v = numbers(col);
      if (v.length < 2) return { error: `"${c.hCol}" has fewer than 2 values.` };
      const nb = Number(c.bins);
      const bins = c.bins.trim() !== "" && nb >= 2 && nb <= 200 ? Math.round(nb) : null;
      return {
        svg: histogramSvg(v, bins, { title: `Distribution of ${c.hCol}`, xLabel: c.hCol, yLabel: "Count", note: `n = ${rows(v.length)}` }),
        alt: `Histogram of ${c.hCol} from ${rows(v.length)} values`, name: `histogram-${c.hCol}`,
      };
    }
    case "scatter": {
      if (!c.sx || !c.sy) return { error: "Choose two numeric columns." };
      const names = c.sg ? [c.sx, c.sy, c.sg] : [c.sx, c.sy];
      const idx = completeRows(ds, names);
      if (idx.length < 3) return { error: "Fewer than 3 rows have a value in every chosen column." };
      const [X, Y] = numMatrix(ds, [c.sx, c.sy], idx);
      let groups: number[] | undefined;
      let groupLabels: string[] | undefined;
      if (c.sg) {
        groupLabels = levels.get(c.sg) ?? [];
        const pos = new Map(groupLabels.map((l, i) => [l, i]));
        const gv = getCol(ds, c.sg)!.values;
        groups = idx.map((i) => pos.get(String(gv[i])) ?? 0);
      }
      const f = c.fit ? simpleFit(X, Y) : null;
      return {
        svg: scatterSvg(X, Y, {
          title: `${c.sy} against ${c.sx}`, xLabel: c.sx, yLabel: c.sy, groups, groupLabels,
          line: f ? { a: f.a, b: f.b } : undefined,
          note: `n = ${rows(idx.length)}${f ? `. Line through all points: y = ${fmtNum(f.a)} + ${fmtNum(f.b)}·x, R² = ${fmtNum(f.r2, 3)}` : ""}`,
        }),
        alt: `Scatter plot of ${c.sy} against ${c.sx}, ${rows(idx.length)} points`, name: `scatter-${c.sy}-vs-${c.sx}`,
      };
    }
    case "line": {
      if (!c.ly) return { error: "Choose a numeric column." };
      let X: number[], Y: number[];
      if (c.lx) {
        const idx = completeRows(ds, [c.lx, c.ly]);
        [X, Y] = numMatrix(ds, [c.lx, c.ly], idx);
      } else {
        const idx = completeRows(ds, [c.ly]);
        Y = numMatrix(ds, [c.ly], idx)[0];
        X = idx.map((i) => i + 1);
      }
      if (Y.length < 2) return { error: "Fewer than 2 rows have values to plot." };
      const by = c.lx || "row number";
      return {
        svg: lineSvg(X, Y, { title: `${c.ly} by ${by}`, xLabel: c.lx || "Row number", yLabel: c.ly }),
        alt: `Line chart of ${c.ly} by ${by}`, name: `line-${c.ly}`,
      };
    }
    case "bar": {
      const cat = getCol(ds, c.bCat);
      if (!cat) return { error: "Choose a category column." };
      const top = Math.max(2, Math.min(30, Math.round(Number(c.bTop)) || 12));
      const meas = c.bMeasure ? getCol(ds, c.bMeasure) : undefined;
      const acc = new Map<string, { n: number; s: number; ss: number }>();
      for (let i = 0; i < ds.rows; i++) {
        const k = cat.values[i];
        if (k === null) continue;
        const key = String(k);
        let a = acc.get(key);
        if (!a) acc.set(key, (a = { n: 0, s: 0, ss: 0 }));
        if (meas) {
          const v = meas.values[i];
          if (typeof v !== "number") continue;
          a.s += v;
          a.ss += v * v;
        }
        a.n++;
      }
      let entries = [...acc.entries()];
      if (!entries.length) return { error: "There are no values to chart." };
      const value = (a: { n: number; s: number }) => (meas ? a.s / a.n : a.n);
      entries.sort((p, q) => value(q[1]) - value(p[1]));
      const total = entries.length;
      entries = entries.slice(0, top);
      const shown = total > top ? `Top ${top} of ${total} categories shown.` : "";
      if (meas) {
        const errors = entries.map(([, a]) => (a.n > 1 ? Math.sqrt(Math.max(0, (a.ss - (a.s * a.s) / a.n) / (a.n - 1)) / a.n) : 0));
        return {
          svg: barSvg(entries.map(([k]) => k), entries.map(([, a]) => a.s / a.n), {
            title: `Mean of ${c.bMeasure} by ${c.bCat}`, xLabel: c.bCat, yLabel: `Mean of ${c.bMeasure}`, errors,
            note: `Error bars show ±1 standard error. ${shown}`.trim(),
          }),
          alt: `Bar chart of the mean of ${c.bMeasure} for each ${c.bCat}`, name: `bar-mean-${c.bMeasure}-by-${c.bCat}`,
        };
      }
      return {
        svg: barSvg(entries.map(([k]) => k), entries.map(([, a]) => a.n), { title: `Rows per ${c.bCat}`, xLabel: c.bCat, yLabel: "Rows", note: shown || undefined }),
        alt: `Bar chart of the number of rows for each ${c.bCat}`, name: `bar-count-${c.bCat}`,
      };
    }
    case "box": {
      const col = getCol(ds, c.xCol);
      if (!col) return { error: "Choose a numeric column." };
      let groups = c.xGroup ? splitByGroup(ds, c.xCol, c.xGroup) : [{ label: c.xCol, values: numbers(col) }];
      groups = groups.filter((g) => g.values.length > 0);
      if (!groups.length) return { error: "There are no values to chart." };
      return {
        svg: boxSvg(groups, { title: c.xGroup ? `${c.xCol} by ${c.xGroup}` : `Distribution of ${c.xCol}`, yLabel: c.xCol, xLabel: c.xGroup || undefined }),
        alt: `Box plot of ${c.xCol}${c.xGroup ? ` for each ${c.xGroup}` : ""}`, name: `box-${c.xCol}`,
      };
    }
    case "heat": {
      if (c.hmSel.length < 2) return { error: "Choose at least 2 numeric columns." };
      if (c.hmSel.length > 20) return { error: "Choose 20 columns or fewer so the map stays readable." };
      const res = correlationMatrix(ds, c.hmSel, c.hmMethod);
      if (typeof res === "string") return { error: res };
      return {
        svg: heatmapSvg(c.hmSel, res.r, { title: `${c.hmMethod === "pearson" ? "Pearson" : "Spearman"} correlation`, note: "Each pair uses the rows where both columns have a value." }),
        alt: `Correlation map of ${c.hmSel.length} columns`, name: "correlation-map",
      };
    }
  }
}

export default function ChartsTab({ ds }: { ds: Dataset }) {
  const nums = colNames(ds, "number");
  const groupCols = useMemo(() => levelCols(ds, 2, 12, "any"), [ds]);
  const catCols = useMemo(() => levelCols(ds, 2, 500, "any"), [ds]);
  const levels = useMemo(() => new Map(groupCols.map((g) => [g.name, g.levels])), [groupCols]);
  const groupNames = groupCols.map((g) => g.name);
  const catNames = catCols.map((g) => g.name);

  const [kind, setKind] = useState<Kind>("hist");
  const [hCol, setHCol] = useState("");
  const [bins, setBins] = useState("");
  const [sx, setSx] = useState("");
  const [sy, setSy] = useState("");
  const [sg, setSg] = useState("");
  const [fit, setFit] = useState(true);
  const [lx, setLx] = useState("");
  const [ly, setLy] = useState("");
  const [bCat, setBCat] = useState("");
  const [bMeasure, setBMeasure] = useState("");
  const [bTop, setBTop] = useState("12");
  const [xCol, setXCol] = useState("");
  const [xGroup, setXGroup] = useState("");
  const [hmSel, setHmSel] = useState<string[] | null>(null);
  const [hmMethod, setHmMethod] = useState<CorrMethod>("pearson");

  const cfg = useMemo<Cfg>(
    () => ({
      kind, hCol: pickValid(hCol, nums), bins, sx: pickValid(sx, nums, 0), sy: pickValid(sy, nums, 1),
      sg: groupNames.includes(sg) ? sg : "", fit, lx: nums.includes(lx) ? lx : "", ly: pickValid(ly, nums),
      bCat: pickValid(bCat, catNames), bMeasure: nums.includes(bMeasure) ? bMeasure : "", bTop,
      xCol: pickValid(xCol, nums), xGroup: groupNames.includes(xGroup) ? xGroup : "",
      hmSel: keepValid(hmSel, nums, nums.slice(0, 10)), hmMethod,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, hCol, bins, sx, sy, sg, fit, lx, ly, bCat, bMeasure, bTop, xCol, xGroup, hmSel, hmMethod, ds],
  );
  const deferred = useDeferredValue(cfg);
  const built = useMemo<Built>(() => {
    try {
      return build(ds, deferred, levels);
    } catch (e) {
      return { error: e instanceof Error ? e.message : "The chart could not be drawn." };
    }
  }, [ds, deferred, levels]);
  const stale = deferred !== cfg;

  return (
    <div className="grid">
      <div className="panel" data-tour="data-controls">
        <h2>Chart type</h2>
        <div className="seg" role="group" aria-label="Chart type">
          {KINDS.map(([k, label]) => (
            <button key={k} className={kind === k ? "active" : ""} aria-pressed={kind === k} onClick={() => setKind(k)}>{label}</button>
          ))}
        </div>
        <p className="muted small">{HELP[kind]}</p>

        {kind === "hist" && (
          <>
            <NameSelect label="Column" names={nums} value={cfg.hCol} onChange={setHCol} />
            <NumberField label="Number of bins" value={bins} onChange={setBins} min={2} max={200} step={1} hint="Optional. Empty means automatic." />
          </>
        )}
        {kind === "scatter" && (
          <>
            <NameSelect label="Horizontal axis (x)" names={nums} value={cfg.sx} onChange={setSx} />
            <NameSelect label="Vertical axis (y)" names={nums} value={cfg.sy} onChange={setSy} />
            <NameSelect label="Colour points by" names={groupNames} value={cfg.sg} onChange={setSg} none="Nothing" hint="Categories with 2 to 12 values." />
            <Check label="Draw a straight-line fit" checked={fit} onChange={setFit} />
          </>
        )}
        {kind === "line" && (
          <>
            <NameSelect label="Horizontal axis" names={nums} value={cfg.lx} onChange={setLx} none="Row number" />
            <NameSelect label="Vertical axis" names={nums} value={cfg.ly} onChange={setLy} />
          </>
        )}
        {kind === "bar" && (
          <>
            <NameSelect label="Category column" names={catNames} value={cfg.bCat} onChange={setBCat} hint="Columns with 2 to 500 distinct values." />
            <NameSelect label="Show" names={nums} value={cfg.bMeasure} onChange={setBMeasure} none="Number of rows" hint="Or the mean of a numeric column." />
            <NumberField label="Most frequent categories to show" value={bTop} onChange={setBTop} min={2} max={30} step={1} />
          </>
        )}
        {kind === "box" && (
          <>
            <NameSelect label="Numeric column" names={nums} value={cfg.xCol} onChange={setXCol} />
            <NameSelect label="Split into groups by" names={groupNames} value={cfg.xGroup} onChange={setXGroup} none="No split" hint="Categories with 2 to 12 values." />
          </>
        )}
        {kind === "heat" && (
          <>
            <CheckList label="Numeric columns" names={nums} selected={cfg.hmSel} onChange={setHmSel} hint="Choose 2 to 20." />
            <Field label="Method">
              <select value={hmMethod} onChange={(e) => setHmMethod(e.target.value as CorrMethod)}>
                <option value="pearson">Pearson (straight-line relationships)</option>
                <option value="spearman">Spearman (rank-based, robust to outliers)</option>
              </select>
            </Field>
          </>
        )}
      </div>

      <div className="panel preview" data-tour="data-results" aria-busy={stale}>
        <h2>Chart</h2>
        {"error" in built ? (
          nums.length === 0 && kind !== "bar" ? <Notice kind="warn">This chart needs numeric columns, and this data has none.</Notice> : <Placeholder>{built.error}</Placeholder>
        ) : (
          <div style={{ opacity: stale ? 0.6 : 1 }}>
            <Chart svg={built.svg} alt={built.alt} name={built.name.replace(/[^\w.-]+/g, "_")} />
          </div>
        )}
        <p className="muted small">Scatter plots show at most 4,000 points, chosen evenly across the data, so large tables stay fast. Statistics use every row.</p>
      </div>
    </div>
  );
}
