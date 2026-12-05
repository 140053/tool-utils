// Renders a CompDoc (lib/computation.ts) to a PDF with pdf-lib. Client-side only; pdf-lib is loaded on demand.
import type { Block, CompDoc } from "./computation";

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const M = 48;
const CONTENT_W = PAGE_W - M * 2;

/** Standard PDF fonts only cover Latin-1; map the usual suspects and replace anything else. */
export function pdfSafe(s: string): string {
  return s
    .replace(/₱/g, "PHP ")
    .replace(/[–—−]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/•/g, "-")
    .replace(/\t/g, "    ")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "?");
}

export async function computationPdf(doc: CompDoc): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);
  type Font = typeof reg;

  const ink = rgb(0.09, 0.1, 0.12), muted = rgb(0.42, 0.45, 0.5), accent = rgb(0.18, 0.36, 0.92), line = rgb(0.85, 0.87, 0.9), soft = rgb(0.96, 0.97, 0.98);

  let page = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;
  const newPage = () => { page = pdf.addPage([PAGE_W, PAGE_H]); y = PAGE_H - M; };
  const need = (h: number) => { if (y - h < M + 14) newPage(); };

  const wrap = (text: string, font: Font, size: number, width: number): string[] => {
    const out: string[] = [];
    for (const para of pdfSafe(text).split("\n")) {
      if (!para.trim()) { out.push(""); continue; }
      let cur = "";
      for (const word of para.split(" ")) {
        const test = cur ? `${cur} ${word}` : word;
        if (font.widthOfTextAtSize(test, size) <= width) { cur = test; continue; }
        if (cur) out.push(cur);
        // a single word wider than the line: break by characters
        let rest = word;
        while (font.widthOfTextAtSize(rest, size) > width) {
          let k = rest.length;
          while (k > 1 && font.widthOfTextAtSize(rest.slice(0, k), size) > width) k--;
          out.push(rest.slice(0, k));
          rest = rest.slice(k);
        }
        cur = rest;
      }
      out.push(cur);
    }
    return out;
  };

  const text = (s: string, x: number, size: number, font: Font, color = ink) => page.drawText(s, { x, y, size, font, color });

  // ---- title block
  page.drawRectangle({ x: 0, y: PAGE_H - 6, width: PAGE_W, height: 6, color: accent });
  for (const l of wrap(doc.title, bold, 18, CONTENT_W)) { y -= 22; text(l, M, 18, bold); }
  y -= 16;
  text(pdfSafe(doc.subtitle ?? "Worked computation"), M, 10, reg, muted);
  y -= 14;
  text(`Generated ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`, M, 9, reg, muted);
  y -= 10;
  page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 0.8, color: line });
  y -= 10;

  let stepNo = 0;

  const drawBlock = (b: Block) => {
    if (b.t === "h") {
      need(34);
      y -= 18;
      text(pdfSafe(b.text), M, 12.5, bold, accent);
      y -= 4;
      page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 0.5, color: line });
      y -= 2;
    } else if (b.t === "p") {
      const ls = wrap(b.text, reg, 10, CONTENT_W);
      for (const l of ls) { need(14); y -= 14; text(l, M, 10, reg); }
      y -= 2;
    } else if (b.t === "step") {
      stepNo += 1;
      const label = `${stepNo}.`;
      const ls = wrap(b.text, bold, 10.5, CONTENT_W - 22);
      need(14 * ls.length + 8);
      y -= 8;
      ls.forEach((l, i) => { y -= 14; if (i === 0) text(label, M, 10.5, bold, accent); text(l, M + 22, 10.5, bold); });
    } else if (b.t === "eq") {
      const size = 8.8, lh = 12, padX = 8, padY = 5;
      const ls = wrap(b.text, mono, size, CONTENT_W - 22 - padX * 2);
      let i = 0;
      while (i < ls.length) {
        // fit as many lines as the page allows, then continue on the next page
        const room = Math.floor((y - M - 14 - padY * 2 - 2) / lh);
        if (room < 2) { newPage(); continue; }
        const take = Math.min(ls.length - i, room);
        const hBox = take * lh + padY * 2;
        page.drawRectangle({ x: M + 22, y: y - hBox - 2, width: CONTENT_W - 22, height: hBox, color: soft, borderColor: line, borderWidth: 0.5 });
        let yy = y - 2 - padY;
        for (let k = 0; k < take; k++) { yy -= lh - 2.4; page.drawText(ls[i + k], { x: M + 22 + padX, y: yy, size, font: mono, color: ink }); yy -= 2.4; }
        y -= hBox + 4;
        i += take;
      }
      y -= 2;
    } else {
      const size = 9, lh = 12, padX = 5, padY = 4;
      const cols = b.head.length;
      const clean = (r: string[]) => r.map((c) => pdfSafe(c));
      const head = clean(b.head), rows = b.rows.map(clean);
      // column widths from the longest cell (capped), scaled to the page
      const natural = head.map((hd, c) => Math.min(190, Math.max(bold.widthOfTextAtSize(hd, size), ...rows.map((r) => reg.widthOfTextAtSize(r[c] ?? "", size))) + padX * 2 + 6));
      const scale = Math.min(1, CONTENT_W / natural.reduce((a, c) => a + c, 0));
      const widths = natural.map((w) => w * scale);
      const tableW = widths.reduce((a, c) => a + c, 0);
      const cellLines = (r: string[], font: Font) => r.map((cell, c) => wrap(cell, font, size, widths[c] - padX * 2));
      const drawRow = (r: string[], font: Font, fill?: ReturnType<typeof rgb>, isTotal = false) => {
        const cl = cellLines(r, font);
        const rowH = Math.max(...cl.map((x) => x.length)) * lh + padY * 2;
        need(rowH + 2);
        if (fill) page.drawRectangle({ x: M, y: y - rowH, width: tableW, height: rowH, color: fill });
        let x = M;
        cl.forEach((lines, c) => {
          lines.forEach((l, k) => {
            const w = font.widthOfTextAtSize(l, size);
            const right = c > 0 && /^[-+<]?[\d.,]/.test(l);
            page.drawText(l, { x: right ? x + widths[c] - padX - w : x + padX, y: y - padY - (k + 1) * lh + 3.2, size, font, color: isTotal ? ink : ink });
          });
          x += widths[c];
        });
        y -= rowH;
        page.drawLine({ start: { x: M, y }, end: { x: M + tableW, y }, thickness: 0.4, color: line });
      };
      y -= 6;
      need(Math.min(rows.length, 2) * 22 + 36); // keep the header together with its first rows
      drawRow(head, bold, rgb(0.9, 0.93, 0.99));
      rows.forEach((r) => {
        const isTotal = /^(total|grand|blend)/i.test(r[0] ?? "");
        // repeat the header if the table breaks across a page
        if (y - 40 < M + 14) { newPage(); drawRow(head, bold, rgb(0.9, 0.93, 0.99)); }
        drawRow(r, isTotal ? bold : reg, isTotal ? soft : undefined, isTotal);
      });
      y -= 4;
    }
  };

  for (const b of doc.blocks) {
    // keep headings and step titles with the content that follows them
    if (b.t === "h" || b.t === "step") need(84);
    drawBlock(b);
  }

  // ---- footers
  const pages = pdf.getPages();
  pages.forEach((pg, i) => {
    pg.drawText(`Tool Utils - Research Tools`, { x: M, y: 24, size: 8, font: reg, color: muted });
    const label = `Page ${i + 1} of ${pages.length}`;
    pg.drawText(label, { x: PAGE_W - M - reg.widthOfTextAtSize(label, 8), y: 24, size: 8, font: reg, color: muted });
  });

  pdf.setTitle(pdfSafe(doc.title));
  pdf.setCreator("Tool Utils");
  return pdf.save();
}

export const pdfFileName = (title: string) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "computation"}.pdf`;
