"use client";

import { useMemo } from "react";
import { missingCount, type Cell, type Dataset } from "@/lib/data-core";
import { Table } from "./ui";

const UNIQUE_CAP = 50_000;

/** One row per column: type, missing values and distinct values. Counting distinct values stops at a cap. */
export default function ColumnTable({ ds }: { ds: Dataset }) {
  const rows = useMemo(
    () =>
      ds.columns.map((c) => {
        const missing = missingCount(c);
        const seen = new Set<Cell>();
        for (const v of c.values) {
          if (v === null) continue;
          seen.add(v);
          if (seen.size >= UNIQUE_CAP) break;
        }
        return { name: c.name, type: c.type, missing, unique: seen.size };
      }),
    [ds],
  );
  return (
    <Table
      caption="Columns with their type, missing values and distinct values"
      head={["Column", "Type", "Missing", "Distinct values"]}
      rows={rows.map((r) => [
        r.name,
        r.type === "number" ? "number" : "text",
        r.missing === 0 ? "none" : `${r.missing.toLocaleString("en-US")} (${((100 * r.missing) / Math.max(1, ds.rows)).toFixed(r.missing / Math.max(1, ds.rows) < 0.01 ? 2 : 1)}%)`,
        r.unique >= UNIQUE_CAP ? `${UNIQUE_CAP.toLocaleString("en-US")}+` : r.unique.toLocaleString("en-US"),
      ])}
    />
  );
}
