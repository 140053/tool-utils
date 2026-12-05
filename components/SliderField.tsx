"use client";

interface Props {
  /** value kept as a string so partial typing ("12.") works */
  value: string;
  onChange: (v: string) => void;
  min: number;
  max: number;
  step: number;
  label?: string;
  /** accessible name when there is no visible label (e.g. inside a table cell) */
  ariaLabel?: string;
  unit?: string;
  hint?: string;
  compact?: boolean;
}

const decimals = (step: number) => (String(step).split(".")[1] ?? "").length;

/** Range slider + number box that stay in sync. The slider's max grows if a larger value is typed. */
export default function SliderField({ value, onChange, min, max, step, label, ariaLabel, unit, hint, compact }: Props) {
  const n = value.trim() === "" ? NaN : Number(value);
  const shown = Number.isFinite(n) ? n : min;
  const top = Math.max(max, shown);
  const slide = (raw: string) => onChange(String(Number(Number(raw).toFixed(decimals(step)))));
  const name = label ?? ariaLabel ?? "Value";

  const number = (
    <input
      aria-label={`${name} (number)`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      inputMode="decimal"
      className="sf-number"
    />
  );
  const range = (
    <input
      type="range"
      aria-label={`${name} (slider)`}
      min={min}
      max={top}
      step={step}
      value={Math.min(Math.max(shown, min), top)}
      onChange={(e) => slide(e.target.value)}
    />
  );

  if (compact) {
    return (
      <div className="sf compact">
        {number}
        {range}
      </div>
    );
  }
  return (
    <div className="sf">
      <div className="sf-head">
        <span>{label}</span>
        <span className="sf-num">{number}{unit && <span className="muted">{unit}</span>}</span>
      </div>
      {range}
      {hint && <small className="muted">{hint}</small>}
    </div>
  );
}
