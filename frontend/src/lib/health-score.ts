import type { Product } from './api';

// ── Health Score ─────────────────────────────────────────────────────────────

export interface HealthScore {
  score: number;       // 0–100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  label: string;
  color: string;
  reasons: string[];
  pros: string[];
  cons: string[];
}

// DV references (based on 2000 kcal diet)
const DV = {
  totalFat:       78,   // g
  saturatedFat:   20,   // g
  transFat:        0,   // g (none recommended)
  cholesterol:   300,   // mg
  sodium:      2300,   // mg
  totalCarbs:   275,   // g
  dietaryFiber:  28,   // g
  totalSugars:    50,   // g  (no DV, using 50g upper limit)
  addedSugars:    50,   // g
  protein:        50,   // g
  vitaminD:      20,   // mcg
  calcium:      1300,   // mg
  iron:          18,   // mg
  potassium:    4700,   // mg
};

function dvPct(val: number | null | undefined, daily: number): number {
  if (val == null || daily === 0) return 0;
  return Math.min(100, (val / daily) * 100);
}

function penalty(dvPct: number, maxPct = 100): number {
  if (dvPct === 0) return 0;
  return Math.min(maxPct, dvPct);
}

export function calcHealthScore(p: Product): HealthScore {
  let score = 100;
  const pros: string[] = [];
  const cons: string[] = [];

  // ── Saturated fat (lower = better) ─────────────────────────────────────────
  const satFatDV = dvPct(p.saturatedFat, DV.saturatedFat);
  if (satFatDV > 20) { score -= Math.min(18, satFatDV * 0.4); cons.push(`${Math.round(satFatDV)}% DV saturated fat`); }
  else if (satFatDV < 5) pros.push('Very low saturated fat');

  // ── Trans fat — penalty even for trace amounts ──────────────────────────────
  if (p.transFat != null && p.transFat > 0) {
    score -= 20;
    cons.push('Contains trans fat');
  }

  // ── Sodium (lower = better) ────────────────────────────────────────────────
  const sodiumDV = dvPct(p.sodium, DV.sodium);
  if (sodiumDV > 30) { score -= Math.min(22, sodiumDV * 0.35); cons.push(`${Math.round(sodiumDV)}% DV sodium`); }

  // ── Added sugars (lower = better) ─────────────────────────────────────────
  const addSugarDV = dvPct(p.addedSugars, DV.addedSugars);
  if (addSugarDV > 15) { score -= Math.min(20, addSugarDV * 0.4); cons.push(`${Math.round(addSugarDV)}% DV added sugars`); }

  // ── Fiber (higher = better bonus) ─────────────────────────────────────────
  const fiberDV = dvPct(p.dietaryFiber, DV.dietaryFiber);
  if (fiberDV > 20) { score += Math.min(12, fiberDV * 0.25); pros.push(`${Math.round(fiberDV)}% DV fiber`); }

  // ── Protein (higher = good) ───────────────────────────────────────────────
  const proteinDV = dvPct(p.protein, DV.protein);
  if (proteinDV > 20) { score += Math.min(10, proteinDV * 0.15); pros.push(`${Math.round(proteinDV)}% DV protein`); }

  // ── Potassium (higher = good) ─────────────────────────────────────────────
  const potDV = dvPct(p.potassium, DV.potassium);
  if (potDV > 10) { score += Math.min(6, potDV * 0.08); }

  // ── Overall calories per serving (only if absurdly high) ─────────────────
  if (p.calories != null && p.servingSize) {
    const calPer100g = (p.calories / (p.servingSize / 100));
    if (calPer100g > 500) { score -= 8; cons.push('Very high calorie density'); }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let grade: HealthScore['grade'];
  let label: string;
  let color: string;

  if (score >= 85) { grade = 'A';  label = 'Excellent';   color = '#30a46c'; }
  else if (score >= 70) { grade = 'B'; label = 'Good';        color = '#8bc34a'; }
  else if (score >= 55) { grade = 'C'; label = 'Fair';        color = '#f5a623'; }
  else if (score >= 40) { grade = 'D'; label = 'Poor';        color = '#e5484d'; }
  else                    { grade = 'F'; label = 'Avoid';      color = '#dc2626'; }

  return { score, grade, label, color, reasons: cons, pros, cons };
}