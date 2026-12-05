// Pure helpers for the e-signature creator: stroke -> SVG path, bounds, SVG documents.

export interface Pt { x: number; y: number }
export type Stroke = Pt[];

export interface SvgDoc { svg: string; width: number; height: number }

const r2 = (n: number) => Math.round(n * 100) / 100;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Smooth SVG path through the points (quadratic curves via midpoints). Also valid for `new Path2D(d)`. */
export function strokePath(s: Stroke): string {
  if (!s.length) return "";
  const p0 = s[0];
  if (s.length === 1) return `M${r2(p0.x)} ${r2(p0.y)}l0.01 0`; // a dot (needs round caps)
  let d = `M${r2(p0.x)} ${r2(p0.y)}`;
  for (let i = 1; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1];
    d += `Q${r2(a.x)} ${r2(a.y)} ${r2((a.x + b.x) / 2)} ${r2((a.y + b.y) / 2)}`;
  }
  const last = s[s.length - 1];
  return d + `L${r2(last.x)} ${r2(last.y)}`;
}

export function bounds(strokes: Stroke[]): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes) for (const p of s) {
    if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}

/** SVG of the drawn signature, cropped to the ink with a small margin. Transparent unless `background` is given. */
export function drawnSvg(strokes: Stroke[], color: string, penWidth: number, background?: string): SvgDoc | null {
  const b = bounds(strokes);
  if (!b) return null;
  const pad = Math.ceil(penWidth / 2 + 8);
  const x = b.minX - pad, y = b.minY - pad;
  const width = Math.max(1, Math.ceil(b.maxX - b.minX + pad * 2));
  const height = Math.max(1, Math.ceil(b.maxY - b.minY + pad * 2));
  const bg = background ? `<rect x="${r2(x)}" y="${r2(y)}" width="${width}" height="${height}" fill="${esc(background)}"/>` : "";
  const paths = strokes.map((s) => `<path d="${strokePath(s)}"/>`).join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${r2(x)} ${r2(y)} ${width} ${height}">` +
    bg +
    `<g fill="none" stroke="${esc(color)}" stroke-width="${penWidth}" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
  return { svg, width, height };
}

export interface SigFont { id: string; label: string; family: string; italic?: boolean }

// System font stacks only (no downloads, works offline). Which face shows depends on the device.
export const SIGNATURE_FONTS: SigFont[] = [
  { id: "script", label: "Script", family: "'Brush Script MT','Segoe Script','Snell Roundhand','Apple Chancery','Lucida Handwriting',cursive" },
  { id: "hand", label: "Handwritten", family: "'Segoe Print','Bradley Hand','Chalkboard SE','Comic Sans MS',cursive" },
  { id: "formal", label: "Formal italic", family: "'Palatino Linotype','Book Antiqua',Palatino,Georgia,serif", italic: true },
  { id: "classic", label: "Classic serif", family: "Georgia,'Times New Roman',serif", italic: true },
];

/** SVG of a typed signature. `textWidth` is the measured width of the text at `size` px. */
export function typedSvg(text: string, font: SigFont, size: number, color: string, textWidth: number, background?: string): SvgDoc | null {
  const t = text.trim();
  if (!t) return null;
  const pad = Math.ceil(size * 0.25);
  const width = Math.ceil(textWidth + pad * 2);
  const height = Math.ceil(size * 1.4 + pad * 2);
  const bg = background ? `<rect width="${width}" height="${height}" fill="${esc(background)}"/>` : "";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    bg +
    `<text x="${pad}" y="${r2(pad + size * 1.05)}" font-size="${size}" font-family="${esc(font.family)}" ` +
    `font-style="${font.italic ? "italic" : "normal"}" fill="${esc(color)}">${esc(t)}</text></svg>`;
  return { svg, width, height };
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
