---
tags: [tool-utils, conventions, css]
aliases: [style]
---
# Conventions

Back to [[index]].

## Components
- Tool UI = `.grid` of two `.panel` sections: inputs left, result/preview right.
- Numeric inputs are kept as strings in state and parsed with `num()`; use `inputMode="decimal"`/`"numeric"`.
- Pure functions in `lib/`, no React imports; components stay thin.
- Adjustable numbers use `components/SliderField.tsx` (range + number box, value kept as a string; `compact` for table cells; slider max grows if a larger value is typed). Used in Formulation and Feed Formulation. Data-entry numbers (ANOVA scores, nutrient composition, prices) stay plain inputs.

## Reusable CSS classes (`app/globals.css`)
| Class | Use |
|---|---|
| `.container` | Page width + padding |
| `.tabs` (`.wrap`) | Pill tab bar; `.tab-link` for a link styled as a tab |
| `.panel`, `.grid`, `.two` | Card, 2-col layout, 2-col form grid |
| `.row` | Inline inputs + button row |
| `.actions` | Button row; `button.ghost` = outlined |
| `.seg` | Segmented toggle |
| `.rt` (+ `tr.total`) | Result table |
| `.payload` | Formula / monospace hint under results |
| `.muted`, `.error` | Text states |
| `.icon-btn` | Small square button |

CSS vars: `--bg --panel --text --muted --border --accent --accent-text --danger` (dark mode via `prefers-color-scheme`).

## Don'ts
- No UI kits, no inline `<style>` blocks, no hard-coded colors (use vars).
- No `<footer>`/block elements directly under `<html>`.
