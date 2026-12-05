# Tool Utils

Browser-only utilities: Next.js App Router + TypeScript, plain CSS, pnpm. Dev: `pnpm dev` (port 3001). No backend, no DB, no uploads.

## Rules
- Everything runs client-side. Never add servers, uploads or analytics.
- Next.js here differs from training data (see `AGENTS.md`). Before using an unfamiliar Next API, read only the one matching file in `node_modules/next/dist/docs/`; do not browse it.
- One `"use client"` component per tool in `components/`; pure logic in `lib/` (no React).
- Styling: `app/globals.css` + CSS vars. No UI libraries. Reuse existing classes (see `.claude/notes/conventions.md`).
- Verify with `./node_modules/.bin/tsc --noEmit`. Don't run `next build` while the server is up (overwrites `.next`).
- Don't commit unless asked.

## Map (read on demand, by path)
| Need | Read |
|---|---|
| Routes, files, data flow | `.claude/notes/architecture.md` |
| CSS classes, patterns, naming | `.claude/notes/conventions.md` |
| Research Tools formulas, check values, backlog | `.claude/notes/research-tools.md` |

## Token hygiene
- Never read `node_modules`, `.next`, lockfiles, `*.tsbuildinfo` (denied in settings).
- `components/OrganizePdf.tsx` is the largest (~390 lines): Grep first, then Read with offset/limit.
- Prefer Edit over rewriting a file. Don't re-read a file just edited.
- Notes use Obsidian `[[wikilinks]]`; Claude does not follow them, so open notes by the path above.
