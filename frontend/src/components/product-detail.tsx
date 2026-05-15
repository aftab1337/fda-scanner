import React, { useState } from 'react';
import type { Product } from '@/lib/api';
import { cn, formatNumber, calcDV } from '@/lib/utils';
import { detectAllergens } from '@/lib/allergen-detector';
import { calcHealthScore } from '@/lib/health-score';
import { useScanStore } from '@/store/scan-store';
import {
  Heart, HeartOff, AlertTriangle, CheckCircle2,
  Zap, Beef, Droplets, Wheat, XCircle,
  Thermometer, Timer, Award, ShieldAlert,
  ChevronRight,
} from 'lucide-react';

const DV_REF = {
  totalFat:       { label: 'Total Fat',      dv: 78,  unit: 'g',  color: '#f5a623' },
  saturatedFat:   { label: 'Saturated Fat',  dv: 20,  unit: 'g',  color: '#e5484d' },
  transFat:       { label: 'Trans Fat',      dv: 0,   unit: 'g',  color: '#dc2626' },
  cholesterol:    { label: 'Cholesterol',  dv: 300, unit: 'mg', color: '#f5a623' },
  sodium:        { label: 'Sodium',        dv: 2300,unit: 'mg', color: '#e5484d' },
  totalCarbs:     { label: 'Total Carbs',   dv: 275, unit: 'g',  color: '#0091ff' },
  dietaryFiber:   { label: 'Fiber',         dv: 28,  unit: 'g',  color: '#30a46c' },
  totalSugars:    { label: 'Total Sugars',  dv: 50,  unit: 'g',  color: '#e5484d' },
  addedSugars:    { label: 'Added Sugars',  dv: 50,  unit: 'g',  color: '#dc2626' },
  protein:        { label: 'Protein',       dv: 50,  unit: 'g',  color: '#30a46c' },
  vitaminD:       { label: 'Vitamin D',     dv: 20,  unit: 'µg', color: '#0091ff' },
  calcium:        { label: 'Calcium',       dv: 1300,unit: 'mg', color: '#0091ff' },
  iron:           { label: 'Iron',           dv: 18,  unit: 'mg', color: '#0091ff' },
  potassium:      { label: 'Potassium',    dv: 4700,unit: 'mg', color: '#0091ff' },
};

interface Props {
  product: Product;
  onClose?: () => void;
}

export function ProductDetail({ product, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<'overview' | 'ingredients' | 'nutrition' | 'health'>('overview');
  const { toggleFavorite, isFavorite } = useScanStore();
  const fav = isFavorite(product.upc);

  const allergens = detectAllergens(product.ingredients);
  const majorAllergens = allergens.filter(a => a.severity === 'major');
  const score = calcHealthScore(product);

  const tabs = [
    { key: 'overview',     label: 'Overview' },
    { key: 'ingredients',  label: 'Ingredients' },
    { key: 'nutrition',     label: 'Nutrition' },
    { key: 'health',        label: 'Health Score' },
  ] as const;

  const tabContent: Record<string, React.ReactElement> = {
    overview: (
      <div className="space-y-6">
        {/* Brand & meta */}
        <div className="space-y-1">
          {product.brandOwner && (
            <p className="text-xs font-medium uppercase tracking-widest text-[var(--color-accent)]">
              {product.brandOwner}
            </p>
          )}
          <p className="text-lg font-semibold text-[var(--color-text)]">{product.description}</p>
          <div className="flex items-center gap-3 pt-1">
            <span className="text-xs text-[var(--color-text-muted)] font-mono">{product.upc}</span>
            {product.servingSize && (
              <>
                <span className="text-[var(--color-border)]">·</span>
                <span className="text-xs text-[var(--color-text-secondary)]">
                  {formatNumber(product.servingSize, 0)} {product.servingSizeUnit}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Calorie hero */}
        <div className="flex items-center justify-between rounded-2xl bg-[var(--color-surface-raised)] p-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-muted)]">Calories per serving</p>
            <p className="text-4xl font-bold tabular-nums text-[var(--color-text)]">
              {product.calories ?? '—'}
            </p>
          </div>
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full text-2xl font-black"
            style={{ background: `${score.color}20`, color: score.color }}
          >
            {score.grade}
          </div>
        </div>

        {/* Allergen warnings */}
        {majorAllergens.length > 0 && (
          <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/8 p-4 space-y-2">
            <div className="flex items-center gap-2 text-[var(--color-danger)] font-semibold text-sm">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              Allergen Warning
            </div>
            <div className="flex flex-wrap gap-2">
              {majorAllergens.map(a => (
                <span
                  key={a.key}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--color-danger)]/15 px-3 py-1 text-xs font-medium text-[var(--color-danger)]"
                >
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  {a.label}
                </span>
              ))}
            </div>
            <p className="text-xs text-[var(--color-text-muted)]">
              Review ingredients before consuming if you have allergies.
            </p>
          </div>
        )}

        {/* Minor allergen flags */}
        {allergens.filter(a => a.severity === 'minor').length > 0 && (
          <div className="flex flex-wrap gap-2">
            {allergens.filter(a => a.severity === 'minor').map(a => (
              <span key={a.key} className="inline-flex items-center gap-1 rounded-full bg-[var(--color-warning)]/10 px-3 py-1 text-xs font-medium text-[var(--color-warning)]">
                {a.label}
              </span>
            ))}
          </div>
        )}

        {/* Quick macros */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Protein',   value: product.protein,       unit: 'g', color: '#30a46c', Icon: Beef },
            { label: 'Carbs',      value: product.totalCarbs,    unit: 'g', color: '#0091ff', Icon: Wheat },
            { label: 'Fat',        value: product.totalFat,       unit: 'g', color: '#f5a623', Icon: Droplets },
          ].map(({ label, value, unit, color, Icon }) => (
            <div key={label} className="rounded-xl bg-[var(--color-surface-raised)] p-4 text-center">
              <Icon className="mx-auto mb-1 h-4 w-4" style={{ color }} aria-hidden="true" />
              <p className="text-xl font-bold tabular-nums" style={{ color }}>{formatNumber(value, 0)}<span className="text-xs font-normal text-[var(--color-text-muted)]"> {unit}</span></p>
              <p className="text-xs text-[var(--color-text-muted)]">{label}</p>
            </div>
          ))}
        </div>
      </div>
    ),

    ingredients: (
      <div className="space-y-4">
        {product.ingredients ? (
          <>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)] whitespace-pre-wrap">
              {product.ingredients}
            </p>
            {allergens.length > 0 && (
              <div className="rounded-xl border border-[var(--color-border)] p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">Detected Allergens</p>
                <div className="flex flex-wrap gap-2">
                  {allergens.map(a => (
                    <span
                      key={a.key}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
                        a.severity === 'major'
                          ? 'bg-[var(--color-danger)]/15 text-[var(--color-danger)]'
                          : 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                      )}
                    >
                      {a.severity === 'major' ? <AlertTriangle className="h-3 w-3" aria-hidden="true" /> : <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                      {a.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <XCircle className="h-10 w-10 text-[var(--color-text-muted)]/30 mb-3" aria-hidden="true" />
            <p className="text-sm text-[var(--color-text-muted)]">No ingredient data available</p>
          </div>
        )}
      </div>
    ),

    nutrition: (
      <div className="space-y-6">
        {/* Serving size */}
        {product.servingSize && (
          <div className="rounded-xl bg-[var(--color-surface-raised)] p-4">
            <p className="text-xs text-[var(--color-text-muted)]">
              Serving size: <span className="font-semibold text-[var(--color-text)]">{formatNumber(product.servingSize, 1)} {product.servingSizeUnit}</span>
            </p>
            {product.calories != null && (
              <p className="text-xs text-[var(--color-text-muted)] mt-1">
                {formatNumber(product.calories, 0)} calories per serving
              </p>
            )}
          </div>
        )}

        {/* Nutrient bars */}
        <div className="space-y-4">
          {Object.entries(DV_REF).map(([key, ref]) => {
            const val = (product as unknown as Record<string, number | null | undefined>)[key];
            const pct = calcDV(val ?? 0, ref.dv);
            const isHigh = pct > 30;
            const barColor = key === 'transFat' ? ref.color : isHigh ? 'var(--color-warning)' : ref.color;

            return (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className={cn('font-medium', isHigh ? 'text-[var(--color-warning)]' : 'text-[var(--color-text-secondary)]')}>
                    {ref.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-[var(--color-text-muted)]">
                      {formatNumber(val, val === ref.dv ? 0 : 1)}{ref.unit}
                    </span>
                    <span
                      className="w-10 rounded-full px-2 py-0.5 text-center text-xs font-semibold"
                      style={{ background: `${ref.color}20`, color: barColor }}
                    >
                      {pct}%
                    </span>
                  </div>
                </div>
                {/* DV bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-raised)]">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${Math.min(100, pct)}%`, background: barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    ),

    health: (
      <div className="space-y-6">
        {/* Score card */}
        <div
          className="relative overflow-hidden rounded-2xl p-6 text-center"
          style={{ background: `linear-gradient(135deg, ${score.color}18, ${score.color}06)` }}
        >
          <div className="absolute inset-0 opacity-10" style={{ background: `radial-gradient(circle at 50% 0%, ${score.color}40, transparent 70%)` }} />
          <div
            className="relative mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-full text-5xl font-black"
            style={{ background: `${score.color}20`, color: score.color }}
          >
            {score.grade}
          </div>
          <p className="text-xl font-bold" style={{ color: score.color }}>{score.label}</p>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            Health Score: <span className="font-semibold text-[var(--color-text)]">{score.score}/100</span>
          </p>
        </div>

        {/* Pros */}
        {score.pros.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">Positives</p>
            {score.pros.map((p, i) => (
              <div key={i} className="flex items-center gap-2 rounded-lg bg-[var(--color-success)]/10 px-4 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
                <span className="text-sm text-[var(--color-success)]">{p}</span>
              </div>
            ))}
          </div>
        )}

        {/* Cons */}
        {score.cons.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">Concerns</p>
            {score.cons.map((c, i) => (
              <div key={i} className="flex items-center gap-2 rounded-lg bg-[var(--color-danger)]/10 px-4 py-2.5">
                <XCircle className="h-4 w-4 shrink-0 text-[var(--color-danger)]" aria-hidden="true" />
                <span className="text-sm text-[var(--color-danger)]">{c}</span>
              </div>
            ))}
          </div>
        )}

        {score.pros.length === 0 && score.cons.length === 0 && (
          <p className="text-center text-sm text-[var(--color-text-muted)] py-8">
            Not enough nutrition data to calculate a health assessment.
          </p>
        )}

        {/* Disclaimer */}
        <p className="text-xs text-[var(--color-text-muted)] text-center leading-relaxed">
          This score is an estimate based on nutrition facts. It does not account for individual dietary needs or medical conditions. Always consult a healthcare professional.
        </p>
      </div>
    ),
  };

  return (
    <div className="flex flex-col h-full bg-[var(--color-bg)]">
      {/* Sticky header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)] glass sticky top-0 z-10">
        <button onClick={onClose} className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors flex items-center gap-1">
          <ChevronRight className="h-4 w-4 rotate-180" aria-hidden="true" /> Back
        </button>
        <button
          onClick={() => toggleFavorite(product.upc)}
          aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-full transition-all',
            fav
              ? 'bg-[var(--color-accent)] text-black'
              : 'bg-[var(--color-surface-raised)] text-[var(--color-text-muted)] hover:text-[var(--color-accent)]'
          )}
        >
          {fav ? <Heart className="h-4 w-4 fill-current" aria-hidden="true" /> : <HeartOff className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto">
        <div className="px-5 py-4 animate-fade-up">
          {tabContent[activeTab]}
        </div>
      </div>

      {/* Sticky tabs */}
      <div className="border-t border-[var(--color-border)] glass">
        <div className="flex">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              aria-selected={activeTab === tab.key}
              role="tab"
              className={cn(
                'flex-1 py-3 text-xs font-semibold transition-colors relative',
                activeTab === tab.key
                  ? 'text-[var(--color-accent)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
              )}
            >
              {tab.label}
              {activeTab === tab.key && (
                <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[var(--color-accent)]" />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}