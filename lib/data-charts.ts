// Chart builders. Each returns a self-contained SVG string (white background, fixed colors) so it can be
// shown in an <img> and exported as SVG or PNG. Pure TypeScript.
import { fmtNum, mean, quantileSorted, sortedCopy } from "./data-core";

const W = 760;
const H = 440;
export const PALETTE = ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#8A8A00", "#555555"];
const INK = "#1d2a25";
const GRID = "#dde3df";
const MUTED = "#5b6a63";
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const trunc = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const r1 = (x: number) => Math.round(x * 10) / 10;

export interface ChartOpts { title?: string; xLabel?: string; yLabel?: string; note?: string }

export function niceTicks(lo: number, hi: number, target = 6): number[] {
  if (!(hi > lo)) {
    lo -= 1;
    hi += 1;
  }
  const raw = (hi - lo) / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const start = Math.floor(lo / step + 1e-9) * step;
  const end = Math.ceil(hi / step - 1e-9) * step;
  const out: number[] = [];
  for (let v = start, i = 0; v <= end + step * 1e-6 && i < 100; i++, v = start + i * step) out.push(Number(v.toPrecision(12)));
  return out;
}

const scale = (d0: number, d1: number, r0: number, r1_: number) => (v: number) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1_ - r0);

function wrap(inner: string, o: ChartOpts, w = W, h = H): string {
  const title = o.title ? `<text x="${w / 2}" y="24" text-anchor="middle" font-size="15" font-weight="600" fill="${INK}">${esc(o.title)}</text>` : "";
  const note = o.note ? `<text x="${w - 12}" y="${h - 8}" text-anchor="end" font-size="11" fill="${MUTED}">${esc(o.note)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="${FONT}"><rect width="${w}" height="${h}" fill="#ffffff"/>${title}${inner}${note}</svg>`;
}

interface Plot { l: number; t: number; r: number; b: number }
const PLOT: Plot = { l: 70, t: 42, r: W - 24, b: H - 58 };

function axisTitles(o: ChartOpts, p: Plot): string {
  let s = "";
  if (o.xLabel) s += `<text x="${(p.l + p.r) / 2}" y="${p.b + 44}" text-anchor="middle" font-size="12.5" fill="${INK}">${esc(trunc(o.xLabel, 60))}</text>`;
  if (o.yLabel) s += `<text transform="translate(16 ${(p.t + p.b) / 2}) rotate(-90)" text-anchor="middle" font-size="12.5" fill="${INK}">${esc(trunc(o.yLabel, 50))}</text>`;
  return s;
}

function yGrid(ticks: number[], sy: (v: number) => number, p: Plot): string {
  return ticks
    .map((t) => `<line x1="${p.l}" x2="${p.r}" y1="${r1(sy(t))}" y2="${r1(sy(t))}" stroke="${GRID}"/><text x="${p.l - 8}" y="${r1(sy(t)) + 4}" text-anchor="end" font-size="11.5" fill="${MUTED}">${fmtNum(t, 3)}</text>`)
    .join("");
}

function xTicks(ticks: number[], sx: (v: number) => number, p: Plot): string {
  return ticks
    .map((t) => `<line x1="${r1(sx(t))}" x2="${r1(sx(t))}" y1="${p.b}" y2="${p.b + 5}" stroke="${MUTED}"/><text x="${r1(sx(t))}" y="${p.b + 19}" text-anchor="middle" font-size="11.5" fill="${MUTED}">${fmtNum(t, 3)}</text>`)
    .join("");
}

const frameLines = (p: Plot) => `<line x1="${p.l}" x2="${p.r}" y1="${p.b}" y2="${p.b}" stroke="${MUTED}"/><line x1="${p.l}" x2="${p.l}" y1="${p.t}" y2="${p.b}" stroke="${MUTED}"/>`;

/* ---------------------------------------------------------------- Histogram */

export function histogramSvg(values: number[], bins: number | null, o: ChartOpts): string {
  const n = values.length;
  const s = sortedCopy(values);
  const lo = s[0], hi = s[n - 1];
  const nb = bins ?? Math.min(40, Math.max(6, Math.ceil(Math.log2(n) + 1)));
  const width = (hi - lo) / nb || 1;
  const counts = new Array<number>(nb).fill(0);
  for (const v of values) counts[Math.min(nb - 1, Math.floor((v - lo) / width))]++;
  const yt = niceTicks(0, Math.max(...counts), 5);
  const p = PLOT;
  const sx = scale(lo, lo + width * nb, p.l, p.r);
  const sy = scale(yt[0], yt[yt.length - 1], p.b, p.t);
  const bars = counts
    .map((c, i) => `<rect x="${r1(sx(lo + i * width)) + 0.5}" y="${r1(sy(c))}" width="${Math.max(r1(sx(lo + (i + 1) * width) - sx(lo + i * width)) - 1, 1)}" height="${r1(sy(0) - sy(c))}" fill="${PALETTE[0]}"/>`)
    .join("");
  return wrap(`${yGrid(yt, sy, p)}${bars}${frameLines(p)}${xTicks(niceTicks(lo, lo + width * nb, 7).filter((t) => t >= lo - 1e-9 && t <= lo + width * nb + 1e-9), sx, p)}${axisTitles({ xLabel: o.xLabel, yLabel: o.yLabel ?? "Count" }, p)}`, o);
}

/* ------------------------------------------------------------------ Scatter */

export interface ScatterOpts extends ChartOpts {
  groups?: number[];
  groupLabels?: string[];
  line?: { a: number; b: number };
  diagonal?: boolean;
  maxPoints?: number;
}

export function scatterSvg(x: number[], y: number[], o: ScatterOpts): string {
  const total = x.length;
  const cap = o.maxPoints ?? 4000;
  const step = total > cap ? total / cap : 1;
  const pick: number[] = [];
  for (let i = 0; i < total; i += step) pick.push(Math.floor(i));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < total; i++) {
    if (x[i] < x0) x0 = x[i];
    if (x[i] > x1) x1 = x[i];
    if (y[i] < y0) y0 = y[i];
    if (y[i] > y1) y1 = y[i];
  }
  if (o.diagonal) {
    x0 = y0 = Math.min(x0, y0);
    x1 = y1 = Math.max(x1, y1);
  }
  const padX = (x1 - x0) * 0.04 || 1, padY = (y1 - y0) * 0.06 || 1;
  const xt = niceTicks(x0 - padX, x1 + padX, 7), yt = niceTicks(y0 - padY, y1 + padY, 6);
  const p = PLOT;
  const sx = scale(xt[0], xt[xt.length - 1], p.l, p.r);
  const sy = scale(yt[0], yt[yt.length - 1], p.b, p.t);
  const dots = pick
    .map((i) => `<circle cx="${r1(sx(x[i]))}" cy="${r1(sy(y[i]))}" r="3" fill="${PALETTE[(o.groups?.[i] ?? 0) % PALETTE.length]}" fill-opacity="0.55"/>`)
    .join("");
  let extra = "";
  const xa = xt[0], xb = xt[xt.length - 1];
  if (o.diagonal) extra += `<line x1="${r1(sx(xa))}" y1="${r1(sy(xa))}" x2="${r1(sx(xb))}" y2="${r1(sy(xb))}" stroke="${MUTED}" stroke-dasharray="5 4"/>`;
  if (o.line) extra += `<line x1="${r1(sx(xa))}" y1="${r1(sy(o.line.a + o.line.b * xa))}" x2="${r1(sx(xb))}" y2="${r1(sy(o.line.a + o.line.b * xb))}" stroke="${INK}" stroke-width="2"/>`;
  let legend = "";
  if (o.groupLabels && o.groupLabels.length > 1) {
    legend = o.groupLabels
      .slice(0, 8)
      .map((g, i) => `<circle cx="${p.r - 110}" cy="${p.t + 14 + i * 18}" r="5" fill="${PALETTE[i % PALETTE.length]}"/><text x="${p.r - 100}" y="${p.t + 18 + i * 18}" font-size="12" fill="${INK}">${esc(trunc(g, 16))}</text>`)
      .join("");
    legend = `<rect x="${p.r - 124}" y="${p.t + 2}" width="124" height="${o.groupLabels.slice(0, 8).length * 18 + 8}" fill="#ffffff" fill-opacity="0.85"/>${legend}`;
  }
  const note = o.note ?? (total > cap ? `showing ${pick.length.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} points` : undefined);
  return wrap(
    `<clipPath id="pa"><rect x="${p.l}" y="${p.t}" width="${p.r - p.l}" height="${p.b - p.t}"/></clipPath>${yGrid(yt, sy, p)}${frameLines(p)}${xTicks(xt, sx, p)}<g clip-path="url(#pa)">${dots}${extra}</g>${legend}${axisTitles(o, p)}`,
    { ...o, note },
  );
}

/* --------------------------------------------------------------------- Line */

export function lineSvg(x: number[], y: number[], o: ChartOpts): string {
  const order = x.map((_, i) => i).sort((a, b) => x[a] - x[b]);
  let xs = order.map((i) => x[i]);
  let ys = order.map((i) => y[i]);
  let note = o.note;
  const MAXP = 800;
  if (xs.length > MAXP) {
    const size = xs.length / MAXP;
    const bx: number[] = [], by: number[] = [];
    for (let b = 0; b < MAXP; b++) {
      const a = Math.floor(b * size), z = Math.max(a + 1, Math.floor((b + 1) * size));
      bx.push(mean(xs.slice(a, z)));
      by.push(mean(ys.slice(a, z)));
    }
    note = note ?? `averaged into ${MAXP} points`;
    xs = bx;
    ys = by;
  }
  const p = PLOT;
  const xt = niceTicks(xs[0], xs[xs.length - 1], 7);
  const yMin = Math.min(...ys), yMax = Math.max(...ys);
  const yt = niceTicks(yMin - (yMax - yMin) * 0.05, yMax + (yMax - yMin) * 0.05, 6);
  const sx = scale(xt[0], xt[xt.length - 1], p.l, p.r);
  const sy = scale(yt[0], yt[yt.length - 1], p.b, p.t);
  const pts = xs.map((v, i) => `${r1(sx(v))},${r1(sy(ys[i]))}`).join(" ");
  return wrap(`${yGrid(yt, sy, p)}${frameLines(p)}${xTicks(xt, sx, p)}<polyline points="${pts}" fill="none" stroke="${PALETTE[0]}" stroke-width="1.8" stroke-linejoin="round"/>${axisTitles(o, p)}`, { ...o, note });
}

/* ---------------------------------------------------------------------- Bars */

export function barSvg(labels: string[], values: number[], o: ChartOpts & { errors?: number[] }): string {
  const n = labels.length;
  const rowH = 26;
  const h = Math.max(220, 80 + n * rowH);
  const left = Math.min(220, 24 + Math.max(...labels.map((l) => Math.min(l.length, 28))) * 6.6);
  const p: Plot = { l: left, t: 42, r: W - 60, b: h - 58 };
  const hi = Math.max(...values.map((v, i) => v + (o.errors?.[i] ?? 0)), 0);
  const lo = Math.min(...values.map((v, i) => v - (o.errors?.[i] ?? 0)), 0);
  const xt = niceTicks(lo, hi, 6);
  const sx = scale(xt[0], xt[xt.length - 1], p.l, p.r);
  const step = (p.b - p.t) / n;
  const bars = labels
    .map((l, i) => {
      const y = p.t + i * step + step * 0.18;
      const bh = step * 0.64;
      const x0 = sx(Math.min(0, values[i])), x1 = sx(Math.max(0, values[i]));
      const err = o.errors?.[i] ? `<line x1="${r1(sx(values[i] - o.errors[i]))}" x2="${r1(sx(values[i] + o.errors[i]))}" y1="${r1(y + bh / 2)}" y2="${r1(y + bh / 2)}" stroke="${INK}"/>` : "";
      return `<text x="${p.l - 8}" y="${r1(y + bh / 2 + 4)}" text-anchor="end" font-size="12" fill="${INK}">${esc(trunc(l, 28))}</text><rect x="${r1(x0)}" y="${r1(y)}" width="${Math.max(r1(x1 - x0), 1)}" height="${r1(bh)}" fill="${PALETTE[0]}"/>${err}<text x="${r1(x1 + 6)}" y="${r1(y + bh / 2 + 4)}" font-size="11.5" fill="${MUTED}">${fmtNum(values[i], 4)}</text>`;
    })
    .join("");
  const grid = xt.map((t) => `<line x1="${r1(sx(t))}" x2="${r1(sx(t))}" y1="${p.t}" y2="${p.b}" stroke="${GRID}"/>`).join("");
  return wrap(`${grid}${bars}<line x1="${p.l}" x2="${p.l}" y1="${p.t}" y2="${p.b}" stroke="${MUTED}"/>${xTicks(xt, sx, p)}${axisTitles({ xLabel: o.xLabel }, p)}`, o, W, h);
}

/* ------------------------------------------------------------------ Box plot */

export function boxSvg(groups: { label: string; values: number[] }[], o: ChartOpts): string {
  const p = PLOT;
  // Plain loops: spreading hundreds of thousands of values into Math.min or Math.max overflows the call stack.
  let lo = Infinity, hi = -Infinity;
  for (const g of groups) for (const v of g.values) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const yt = niceTicks(lo, hi, 6);
  const sy = scale(yt[0], yt[yt.length - 1], p.b, p.t);
  const step = (p.r - p.l) / groups.length;
  const bw = Math.min(70, step * 0.55);
  const body = groups
    .map((g, i) => {
      const s = sortedCopy(g.values);
      const q1 = quantileSorted(s, 0.25), med = quantileSorted(s, 0.5), q3 = quantileSorted(s, 0.75);
      const iqr = q3 - q1;
      const wl = s.find((v) => v >= q1 - 1.5 * iqr) ?? q1;
      let wh = q3;
      for (let k = s.length - 1; k >= 0; k--) if (s[k] <= q3 + 1.5 * iqr) { wh = s[k]; break; }
      const cx = p.l + step * (i + 0.5);
      const out = Array.from(s).filter((v) => v < wl || v > wh).slice(0, 200)
        .map((v) => `<circle cx="${r1(cx)}" cy="${r1(sy(v))}" r="2.6" fill="none" stroke="${INK}"/>`).join("");
      const c = PALETTE[i % PALETTE.length];
      return `<line x1="${r1(cx)}" x2="${r1(cx)}" y1="${r1(sy(wl))}" y2="${r1(sy(wh))}" stroke="${INK}"/><line x1="${r1(cx - bw / 4)}" x2="${r1(cx + bw / 4)}" y1="${r1(sy(wl))}" y2="${r1(sy(wl))}" stroke="${INK}"/><line x1="${r1(cx - bw / 4)}" x2="${r1(cx + bw / 4)}" y1="${r1(sy(wh))}" y2="${r1(sy(wh))}" stroke="${INK}"/><rect x="${r1(cx - bw / 2)}" y="${r1(sy(q3))}" width="${r1(bw)}" height="${Math.max(r1(sy(q1) - sy(q3)), 1)}" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="1.5"/><line x1="${r1(cx - bw / 2)}" x2="${r1(cx + bw / 2)}" y1="${r1(sy(med))}" y2="${r1(sy(med))}" stroke="${INK}" stroke-width="2.2"/>${out}<text x="${r1(cx)}" y="${p.b + 19}" text-anchor="middle" font-size="12" fill="${INK}">${esc(trunc(g.label, Math.max(6, Math.floor(step / 7))))}</text><text x="${r1(cx)}" y="${p.b + 33}" text-anchor="middle" font-size="10.5" fill="${MUTED}">n = ${g.values.length}</text>`;
    })
    .join("");
  return wrap(`${yGrid(yt, sy, p)}${frameLines(p)}${body}${axisTitles({ xLabel: undefined, yLabel: o.yLabel }, { ...p, b: p.b - 6 })}`, o);
}

/* ------------------------------------------------------------------ Heatmap */

function mix(a: [number, number, number], b: [number, number, number], t: number): string {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}

export function heatmapSvg(names: string[], r: number[][], o: ChartOpts): string {
  const n = names.length;
  const labelW = Math.min(150, 20 + Math.max(...names.map((s) => Math.min(s.length, 18))) * 6.8);
  const cell = Math.max(34, Math.min(62, Math.floor(560 / n)));
  const w = Math.max(W, labelW + cell * n + 40);
  const top = 44;
  const h = top + cell * n + 90;
  let body = "";
  for (let i = 0; i < n; i++) {
    body += `<text x="${labelW - 8}" y="${top + i * cell + cell / 2 + 4}" text-anchor="end" font-size="12" fill="${INK}">${esc(trunc(names[i], 18))}</text>`;
    body += `<text transform="translate(${labelW + i * cell + cell / 2 + 4} ${top + n * cell + 12}) rotate(40)" font-size="12" fill="${INK}">${esc(trunc(names[i], 18))}</text>`;
    for (let j = 0; j < n; j++) {
      const v = r[i][j];
      const fill = Number.isFinite(v) ? (v >= 0 ? mix([255, 255, 255], [33, 102, 172], Math.min(1, v)) : mix([255, 255, 255], [178, 24, 43], Math.min(1, -v))) : "#eeeeee";
      body += `<rect x="${labelW + j * cell}" y="${top + i * cell}" width="${cell}" height="${cell}" fill="${fill}" stroke="#ffffff"/>`;
      if (Number.isFinite(v)) body += `<text x="${labelW + j * cell + cell / 2}" y="${top + i * cell + cell / 2 + 4}" text-anchor="middle" font-size="${cell < 44 ? 10.5 : 12}" fill="${Math.abs(v) > 0.6 ? "#ffffff" : INK}">${v.toFixed(2)}</text>`;
    }
  }
  return wrap(body, o, w, h);
}
