// A small made-up dataset for trying the tool: study hours, GPA and exam results, with deliberate flaws to clean.
import { buildDataset, mulberry32, type Dataset } from "./data-core";

export function sampleDataset(): Dataset {
  const rng = mulberry32(2026);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const n = 240;
  const id: string[] = [], group: string[] = [], hours: string[] = [], gpa: string[] = [], att: string[] = [], score: string[] = [], passed: string[] = [];
  for (let i = 0; i < n; i++) {
    const treat = rng() < 0.5;
    let h = Math.max(0.5, 6 + 2.6 * gauss());
    const g = Math.min(4, Math.max(1.8, 3 + 0.5 * gauss()));
    const a = Math.min(100, Math.max(55, 85 + 9 * gauss()));
    const s = Math.min(100, Math.max(0, 28 + 3.2 * h + 9 * g + 0.15 * a + (treat ? 4 : 0) + 6 * gauss()));
    if (i === 17) h = 60; // typing error
    id.push(`S${String(i + 1).padStart(3, "0")}`);
    group.push(treat ? (rng() < 0.08 ? "TREATMENT " : "Treatment") : rng() < 0.08 ? "control" : "Control");
    hours.push(i % 41 === 5 ? "NA" : h.toFixed(1));
    gpa.push(i % 23 === 7 ? "" : g.toFixed(2));
    att.push(a.toFixed(0));
    score.push(s.toFixed(1));
    passed.push(s >= 70 ? "yes" : "no");
  }
  for (const k of [3, 40, 90]) {
    id.push(id[k]); group.push(group[k]); hours.push(hours[k]); gpa.push(gpa[k]); att.push(att[k]); score.push(score[k]); passed.push(passed[k]);
  }
  return { ...buildDataset("sample-study.csv", ["student_id", "group", "hours_studied", "prior_gpa", "attendance_pct", "exam_score", "passed"], [id, group, hours, gpa, att, score, passed]) };
}
