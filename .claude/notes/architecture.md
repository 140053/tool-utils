---
tags: [tool-utils, architecture]
aliases: [structure]
---
# Architecture

Next.js App Router, client-side tools. See [[conventions]] for style, [[research-tools]] for the research page.

## Routes
| Route | File | Notes |
|---|---|---|
| `/` | `app/page.tsx` | Tab switcher (QR, Barcode, Organize PDF, E-Signature) + link to `/research` |
| `/research` | `app/research/page.tsx` | Server component shell around `ResearchTools` |
| layout | `app/layout.tsx` | Metadata, global CSS, footer (inside `<body>`) |

## Components → logic
| Component | Logic in `lib/` |
|---|---|
| `QrGenerator.tsx` | `qr-templates.ts`, `download.ts` |
| `BarcodeGenerator.tsx` | `barcode-formats.ts`, `download.ts` |
| `OrganizePdf.tsx` | `pdf-organize.ts` (pdf-lib, pdfjs-dist) |
| `SignatureCreator.tsx` | `signature.ts` (stroke→SVG path, SVG docs), `download.ts`; uses `SliderField` |
| `ResearchTools.tsx` | `research-stats.ts` |
| `ComputationView.tsx` (under every research tool) | `computation.ts` (builds `CompDoc`), `computation-pdf.ts` (pdf-lib, loaded on demand) |
| `AnovaDesigns.tsx` (used by ResearchTools) | `research-stats.ts` |
| `FeedFormulation.tsx` (used by ResearchTools) | `feed-formulation.ts` |

## E-signature notes
Draw (pointer events on a 600×220 logical canvas, 2× backing store; strokes kept as point arrays → undo/clear) or Type (system font stacks, measured via canvas on the client in `useEffect` to avoid hydration mismatch). Both produce an SVG string; PNG = `svgToPngBlob(svg, 4)` (transparent unless "white background"). Preview uses a data-URL `<img>`, never `innerHTML`. Not a certified digital signature.

## Libraries
`qrcode`, `jsbarcode`, `pdf-lib`, `pdfjs-dist`. No state library; local `useState` only.

## Run
`pnpm dev` → http://localhost:3001. Type check: `./node_modules/.bin/tsc --noEmit`.
