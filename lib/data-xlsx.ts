// Minimal .xlsx reader: zip directory + DecompressionStream + a small XML scanner. No dependencies.
// Reads values only (cached formula results). Dates arrive as Excel serial numbers.
import { LIMITS } from "./data-core";

interface ZipEntry { name: string; method: number; csize: number; offset: number }

function readZipDirectory(buf: ArrayBuffer): Map<string, ZipEntry> {
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This is not a valid .xlsx file (zip directory not found).");
  const count = dv.getUint16(eocd + 10, true);
  const cd = dv.getUint32(eocd + 16, true);
  if (count === 0xffff || cd === 0xffffffff) throw new Error("Zip64 workbooks are not supported. Save a smaller file or export CSV.");
  const dec = new TextDecoder();
  const out = new Map<string, ZipEntry>();
  let p = cd;
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("The .xlsx zip directory is damaged.");
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen));
    out.set(name, { name, method, csize, offset });
    p += 46 + nlen + elen + clen;
  }
  return out;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readEntry(buf: ArrayBuffer, e: ZipEntry): Promise<string> {
  const dv = new DataView(buf);
  if (dv.getUint32(e.offset, true) !== 0x04034b50) throw new Error("The .xlsx zip entry is damaged.");
  const start = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
  const raw = new Uint8Array(buf, start, e.csize);
  let bytes: Uint8Array;
  if (e.method === 0) bytes = raw;
  else if (e.method === 8) bytes = await inflateRaw(raw);
  else throw new Error("This workbook uses an unsupported zip compression method.");
  return new TextDecoder().decode(bytes);
}

const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];

function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[e];
  });
}

function textOf(xml: string): string {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  for (const m of clean.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) out += m[1] ?? "";
  return decodeXml(out);
}

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export interface Workbook {
  sheets: string[];
  /** Returns the sheet as rows of text, first row = header. */
  read(index: number): Promise<string[][]>;
}

export async function openWorkbook(buf: ArrayBuffer): Promise<Workbook> {
  const zip = readZipDirectory(buf);
  const get = async (name: string) => {
    const e = zip.get(name);
    return e ? readEntry(buf, e) : null;
  };
  const wbXml = await get("xl/workbook.xml");
  if (!wbXml) throw new Error("This zip file is not an Excel workbook (xl/workbook.xml is missing).");
  const relsXml = (await get("xl/_rels/workbook.xml.rels")) ?? "";
  const rels = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], "Id");
    const target = attr(m[0], "Target");
    if (id && target) rels.set(id, target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  }
  const sheets: { name: string; path: string }[] = [];
  for (const m of wbXml.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], "name");
    const rid = attr(m[0], "r:id");
    const path = rid ? rels.get(rid) : undefined;
    if (name && path) sheets.push({ name: decodeXml(name), path });
  }
  if (!sheets.length) throw new Error("The workbook has no readable sheets.");

  let shared: string[] | null = null;
  const loadShared = async () => {
    if (shared) return shared;
    shared = [];
    const xml = await get("xl/sharedStrings.xml");
    if (xml) for (const m of xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) shared.push(textOf(m[1] ?? ""));
    return shared;
  };

  return {
    sheets: sheets.map((s) => s.name),
    async read(index: number) {
      const sheet = sheets[index];
      const xml = sheet && (await get(sheet.path));
      if (!xml) throw new Error("That sheet could not be read.");
      const strings = await loadShared();
      const table: string[][] = [];
      let seqRow = -1;
      let seqCol = -1;
      for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = m[1];
        const ref = /\br="([A-Z]+)(\d+)"/.exec(attrs);
        let r: number;
        let c: number;
        if (ref) {
          c = colIndex(ref[1]);
          r = parseInt(ref[2], 10) - 1;
        } else {
          c = seqCol + 1;
          r = Math.max(seqRow, 0);
        }
        seqRow = r;
        seqCol = c;
        if (r > LIMITS.rows) throw new Error(`The sheet has more than ${LIMITS.rows.toLocaleString("en-US")} rows. Filter it in Excel or export CSV.`);
        const inner = m[2] ?? "";
        const t = attr(attrs, "t") ?? "n";
        let value = "";
        if (t === "inlineStr") value = textOf(inner);
        else {
          const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner)?.[1];
          if (v !== undefined) {
            if (t === "s") value = strings[parseInt(v, 10)] ?? "";
            else if (t === "b") value = v.trim() === "1" ? "TRUE" : "FALSE";
            else if (t === "e") value = "";
            else value = decodeXml(v).trim();
          }
        }
        if (value === "") continue;
        while (table.length <= r) table.push([]);
        const row = table[r];
        while (row.length <= c) row.push("");
        row[c] = value;
      }
      const rows = table.filter((r) => r.some((v) => v !== ""));
      if (!rows.length) throw new Error("That sheet is empty.");
      return rows;
    },
  };
}
