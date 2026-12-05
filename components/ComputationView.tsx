"use client";

import { useState } from "react";
import type { CompDoc } from "@/lib/computation";
import { downloadBlob } from "@/lib/download";

/** Worked, step-by-step solution for the tool's current inputs, with a PDF download. */
export default function ComputationView({ doc }: { doc: CompDoc | null }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const download = async () => {
    if (!doc) return;
    setBusy(true);
    setMsg("");
    try {
      const { computationPdf, pdfFileName } = await import("@/lib/computation-pdf");
      const bytes = await computationPdf(doc);
      downloadBlob(new Blob([bytes as BlobPart], { type: "application/pdf" }), pdfFileName(doc.title));
      setMsg("PDF downloaded.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not create the PDF.");
    } finally {
      setBusy(false);
    }
  };

  let stepNo = 0;
  return (
    <section className="panel comp" style={{ marginTop: 16 }}>
      <div className="comp-bar">
        <h2 style={{ margin: 0 }}>Computation</h2>
        <div className="actions" style={{ marginTop: 0 }}>
          <button className="ghost" disabled={!doc} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Hide computation" : "View computation"}
          </button>
          <button disabled={!doc || busy} onClick={download}>{busy ? "Creating PDF…" : "Download PDF"}</button>
        </div>
      </div>
      {!doc && <p className="muted" style={{ marginTop: 10 }}>Enter valid inputs to see the worked solution.</p>}
      {msg && <p className="muted" role="status" style={{ marginTop: 10 }}>{msg}</p>}
      {open && doc && (
        <div className="comp-body">
          <h3>{doc.title}</h3>
          {doc.blocks.map((b, i) => {
            if (b.t === "h") return <h4 key={i}>{b.text}</h4>;
            if (b.t === "p") return <p key={i}>{b.text}</p>;
            if (b.t === "step") { stepNo += 1; return <p key={i} className="comp-step"><span>{stepNo}.</span> {b.text}</p>; }
            if (b.t === "eq") return <pre key={i} className="comp-eq">{b.text}</pre>;
            return (
              <div className="scroll-x" key={i}>
                <table className="rt">
                  <thead><tr>{b.head.map((hd, c) => <th key={c}>{hd}</th>)}</tr></thead>
                  <tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((cell, c) => <td key={c}>{cell}</td>)}</tr>)}</tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
