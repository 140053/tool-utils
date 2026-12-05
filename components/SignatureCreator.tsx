"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import SliderField from "@/components/SliderField";
import { downloadBlob, downloadText, svgToPngBlob } from "@/lib/download";
import {
  SIGNATURE_FONTS, drawnSvg, strokePath, svgDataUrl, typedSvg, type Pt, type Stroke, type SvgDoc,
} from "@/lib/signature";

const W = 600; // logical drawing-pad size; the canvas backing store is 2x for sharpness
const H = 220;
const SCALE = 2;
const INKS = ["#111111", "#0b2a8a", "#1b5e20", "#8b0000"];

type Mode = "draw" | "type";

export default function SignatureCreator() {
  const [mode, setMode] = useState<Mode>("draw");
  const [color, setColor] = useState(INKS[1]);
  const [penWidth, setPenWidth] = useState("3");
  const [whiteBg, setWhiteBg] = useState(false);
  const [status, setStatus] = useState("");

  // draw mode
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef<Stroke | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);

  // type mode
  const [text, setText] = useState("Your Name");
  const [fontId, setFontId] = useState(SIGNATURE_FONTS[0].id);
  const [size, setSize] = useState("72");
  const [typed, setTyped] = useState<SvgDoc | null>(null);

  const pen = Math.max(0.5, Number(penWidth) || 3);
  const bg = whiteBg ? "#ffffff" : undefined;

  /* ----- drawing pad ----- */
  const redraw = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // signing line
    ctx.save();
    ctx.strokeStyle = "rgba(128,128,128,.55)";
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(24, H - 48); ctx.lineTo(W - 24, H - 48); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = color;
    ctx.lineWidth = pen;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const all = live.current ? [...strokes, live.current] : strokes;
    for (const s of all) ctx.stroke(new Path2D(strokePath(s)));
  };
  useEffect(redraw); // cheap: runs after every render, the pad only re-renders on edits

  const point = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) * W) / rect.width, y: ((e.clientY - rect.top) * H) / rect.height };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    live.current = [point(e)];
    redraw();
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!live.current) return;
    const p = point(e);
    const last = live.current[live.current.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 0.8) return; // drop jitter
    live.current.push(p);
    redraw();
  };
  const up = () => {
    if (!live.current) return;
    const s = live.current;
    live.current = null;
    setStrokes((prev) => [...prev, s]);
  };

  /* ----- typed signature (measured on the client only, so SSR/hydration stay identical) ----- */
  const font = SIGNATURE_FONTS.find((f) => f.id === fontId)!;
  const sizeN = Math.max(12, Number(size) || 72);
  useEffect(() => {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return;
    ctx.font = `${font.italic ? "italic " : ""}${sizeN}px ${font.family}`;
    setTyped(typedSvg(text, font, sizeN, color, ctx.measureText(text.trim()).width, bg));
  }, [text, font, sizeN, color, bg]);

  /* ----- output ----- */
  const doc = useMemo<SvgDoc | null>(() => (mode === "draw" ? drawnSvg(strokes, color, pen, bg) : typed), [mode, strokes, color, pen, bg, typed]);

  const run = async (fn: () => Promise<void> | void, ok: string) => {
    try { await fn(); setStatus(ok); } catch (e) { setStatus(e instanceof Error ? e.message : "Something went wrong."); }
  };
  const png = () => svgToPngBlob(doc!.svg, 4);
  const downloadPng = () => run(async () => downloadBlob(await png(), "signature.png"), "PNG downloaded.");
  const downloadSvg = () => run(() => downloadText(doc!.svg, "signature.svg"), "SVG downloaded.");
  const copyPng = () =>
    run(async () => {
      if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error("Copying images isn’t supported in this browser.");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]);
    }, "Copied to clipboard.");

  const hasInk = mode === "draw" ? strokes.length > 0 : !!typed;

  return (
    <div className="grid">
      <section className="panel">
        <h2>Create</h2>
        <div className="seg" role="group" aria-label="Signature method">
          <button className={mode === "draw" ? "active" : ""} onClick={() => setMode("draw")}>Draw</button>
          <button className={mode === "type" ? "active" : ""} onClick={() => setMode("type")}>Type</button>
        </div>

        {mode === "draw" ? (
          <>
            <canvas
              ref={canvasRef}
              width={W * SCALE}
              height={H * SCALE}
              role="img"
              aria-label="Signature drawing pad. Draw with a mouse, finger or pen."
              className="sig-pad"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
            />
            <div className="actions">
              <button className="ghost" disabled={!strokes.length} onClick={() => setStrokes(strokes.slice(0, -1))}>Undo</button>
              <button className="ghost" disabled={!strokes.length} onClick={() => setStrokes([])}>Clear</button>
            </div>
            <SliderField label="Pen thickness" unit="px" value={penWidth} onChange={setPenWidth} min={1} max={12} step={0.5} />
          </>
        ) : (
          <>
            <label>Your name<input value={text} onChange={(e) => setText(e.target.value)} maxLength={60} /></label>
            <label>Style
              <select value={fontId} onChange={(e) => setFontId(e.target.value)}>
                {SIGNATURE_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <small>Uses fonts installed on your device, so the look can differ between devices. Export to PNG/SVG to lock it in.</small>
            </label>
            <SliderField label="Size" unit="px" value={size} onChange={setSize} min={32} max={160} step={2} />
          </>
        )}

        <h2>Ink</h2>
        <div className="sig-inks" role="group" aria-label="Ink color">
          {INKS.map((c) => (
            <button key={c} className={`sig-ink${color === c ? " on" : ""}`} style={{ background: c }} aria-label={`Ink ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} />
          ))}
          <input type="color" aria-label="Custom ink color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 44, margin: 0 }} />
        </div>
        <label className="check" style={{ marginTop: 12 }}>
          <input type="checkbox" checked={whiteBg} onChange={(e) => setWhiteBg(e.target.checked)} />
          White background (otherwise transparent)
        </label>
      </section>

      <section className="panel preview">
        <h2>Preview</h2>
        <div className="canvas">
          {hasInk && doc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={svgDataUrl(doc.svg)} alt="Your signature" style={{ maxWidth: "100%", height: "auto" }} />
          ) : (
            <p className="muted">{mode === "draw" ? "Draw your signature on the pad." : "Type your name."}</p>
          )}
        </div>
        <div className="actions">
          <button disabled={!hasInk} onClick={downloadPng}>Download PNG</button>
          <button className="ghost" disabled={!hasInk} onClick={downloadSvg}>Download SVG</button>
          <button className="ghost" disabled={!hasInk} onClick={copyPng}>Copy image</button>
        </div>
        {status && <p className="muted" role="status" style={{ marginTop: 10 }}>{status}</p>}
        <p className="muted" style={{ marginTop: 12 }}>
          The PNG is cropped tightly to your signature{whiteBg ? "" : " with a transparent background"}, ready to place on documents. It’s an image of your
          signature, not a certified digital signature. Nothing leaves your browser.
        </p>
      </section>
    </div>
  );
}
