"use client";

import { useMemo, useState } from "react";
import { fmtNum, missingCount, type Dataset } from "@/lib/data-core";
import { summarizeNumber, summarizeText, type NumSummary, type TextSummary } from "@/lib/data-stats";
import ColumnTable from "./ColumnTable";
import { ActionStatus, DataPreview, KV, Notice, Table, useAction } from "./ui";

interface Summ { nums: NumSummary[]; texts: TextSummary[] }

const compute = (ds: Dataset): Summ => ({
  nums: ds.columns.filter((c) => c.type === "number").map(summarizeNumber),
  texts: ds.columns.filter((c) => c.type === "text").map((c) => summarizeText(c, 3)),
});

function Summaries({ ds }: { ds: Dataset }) {
  const numeric = ds.columns.filter((c) => c.type === "number").length;
  // Sorting every numeric column of a very large table takes a few seconds, so those wait for a click.
  const auto = ds.rows * numeric <= 1_500_000;
  const autoRes = useMemo(() => (auto ? compute(ds) : null), [ds, auto]);
  const [manual, setManual] = useState<{ ds: Dataset; res: Summ } | null>(null);
  const { busy, error, run } = useAction();
  const res = autoRes ?? (manual && manual.ds === ds ? manual.res : null);

  if (!res) {
    return (
      <>
        <p className="muted">This table is large, so the summary is calculated on request.</p>
        <div className="actions">
          <button
            onClick={async () => {
              const r = await run("Calculating summary statistics…", () => compute(ds));
              if (r) setManual({ ds, res: r });
            }}
            disabled={!!busy}
          >
            Calculate summary statistics
          </button>
        </div>
        <ActionStatus busy={busy} error={error} />
      </>
    );
  }

  const f = (x: number) => fmtNum(x, 4);
  return (
    <>
      {res.nums.length > 0 && (
        <>
          <Table
            caption="Summary statistics for numeric columns"
            head={["Column", "n", "Missing", "Mean", "SD", "Min", "Q1", "Median", "Q3", "Max", "Skew", "Kurtosis"]}
            rows={res.nums.map((s) => [
              s.name, s.n.toLocaleString("en-US"), s.missing.toLocaleString("en-US"),
              f(s.mean), f(s.sd), f(s.min), f(s.q1), f(s.median), f(s.q3), f(s.max), f(s.skew), f(s.kurt),
            ])}
          />
          <p className="muted small">
            SD is the sample standard deviation. Q1 and Q3 are the 25th and 75th percentiles. Skew is 0 for a symmetric
            distribution; kurtosis is reported as excess kurtosis, which is 0 for a normal curve.
          </p>
        </>
      )}
      {res.texts.length > 0 && (
        <Table
          caption="Summary of text columns"
          head={["Column", "n", "Missing", "Distinct", "Most common values"]}
          rows={res.texts.map((s) => [
            s.name, s.n.toLocaleString("en-US"), s.missing.toLocaleString("en-US"), s.unique.toLocaleString("en-US"),
            s.top.map((t) => `${t.value} (${t.count.toLocaleString("en-US")})`).join("; "),
          ])}
        />
      )}
    </>
  );
}

export default function DataTab({
  ds, fileName, exporting, onExport,
}: { ds: Dataset; fileName: string; exporting: boolean; onExport: (kind: "csv" | "json") => void }) {
  const stats = useMemo(() => {
    const numeric = ds.columns.filter((c) => c.type === "number").length;
    const missing = ds.columns.reduce((s, c) => s + missingCount(c), 0);
    return { numeric, text: ds.columns.length - numeric, missing };
  }, [ds]);
  const cells = ds.rows * ds.columns.length;

  return (
    <div className="stack">
      <section className="panel" data-tour="data-overview">
        <h2>Dataset</h2>
        <KV
          rows={[
            ["Source", fileName],
            ["Rows", ds.rows.toLocaleString("en-US")],
            ["Columns", `${ds.columns.length.toLocaleString("en-US")} (${stats.numeric} numeric, ${stats.text} text)`],
            ["Missing cells", `${stats.missing.toLocaleString("en-US")}${cells ? ` (${((100 * stats.missing) / cells).toFixed(2)}%)` : ""}`],
          ]}
        />
        <ColumnTable ds={ds} />
        <Notice>
          A column is numeric only when every non-missing value is a number. If a column you expect to be numeric shows
          as text, it contains something else, such as units or stray characters. Fix it under Clean, then Convert type.
        </Notice>
        <div className="actions" data-tour="data-export">
          <button className="ghost" onClick={() => onExport("csv")} disabled={exporting}>Download CSV</button>
          <button className="ghost" onClick={() => onExport("json")} disabled={exporting}>Download JSON</button>
        </div>
        <p className="muted small">Downloads contain the data as it is now, including every cleaning and transform step.</p>
      </section>

      <section className="panel">
        <h2>Preview</h2>
        <DataPreview ds={ds} rows={20} />
      </section>

      <section className="panel">
        <h2>Summary statistics</h2>
        <Summaries ds={ds} />
      </section>
    </div>
  );
}
