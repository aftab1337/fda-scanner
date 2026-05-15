import { useEffect, useRef, useState, useCallback } from 'react';
import { Search, Zap, History, Heart, Trash2, ChevronRight } from 'lucide-react';
import { Scanner } from './components/scanner-view';
import { ProductDetail } from './components/product-detail';
import { useScanStore } from './store/scan-store';
import { searchProducts, getProductByUpc, type Product } from './lib/api';
import { cn } from './lib/utils';
import { detectAllergens } from './lib/allergen-detector';
import { calcHealthScore } from './lib/health-score';

function debounce<T>(fn: (arg: T) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout>;
  return (arg: T) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(arg), ms);
  };
}

export default function App() {
  const [view, setView] = useState<'home' | 'scanner' | 'product' | 'history' | 'favorites'>('home');
  const [product, setProduct] = useState<Product | null>(null);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { history, favorites, addScan, removeFromHistory, clearHistory, toggleFavorite } = useScanStore();

  const handleProductFound = useCallback(async (upc: string) => {
    setLoading(true);
    setError(null);
    try {
      const p = await getProductByUpc(upc.trim());
      addScan(p);
      setProduct(p);
      setView('product');
    } catch {
      setError(`No product found for barcode: ${upc}`);
      setTimeout(() => setError(null), 4000);
    } finally {
      setLoading(false);
    }
  }, [addScan]);

  // Debounced search
  const debouncedSearch = useCallback(
    debounce(async (q: string) => {
      if (!q.trim()) { setSearchResults([]); return; }
      setSearching(true);
      try {
        const results = await searchProducts(q.trim(), 12);
        setSearchResults(results);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 320),
    []
  );

  useEffect(() => { debouncedSearch(query); }, [query, debouncedSearch]);

  return (
    <div className="noise flex min-h-screen flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* ── Top nav ─────────────────────────────────────────── */}
      {view !== 'product' && (
        <header className="sticky top-0 z-20 flex items-center justify-between px-5 py-3 border-b border-[var(--color-border)] glass">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--color-accent)]">
              <Zap className="h-4 w-4 text-black" aria-hidden="true" />
            </div>
            <span className="text-sm font-bold tracking-tight">FDA Scanner</span>
          </div>
          <nav className="flex items-center gap-1">
            {([
              { key: 'history',   Icon: History,  label: 'History'  },
              { key: 'favorites', Icon: Heart,    label: 'Saved'     },
            ] as const).map(({ key, Icon, label }) => (
              <button
                key={key}
                onClick={() => setView(key)}
                aria-label={label}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--color-text-muted)] hover:bg-[var(--color-surface-raised)] transition-colors"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            ))}
          </nav>
        </header>
      )}

      {/* ── Error toast ──────────────────────────────────────── */}
      {error && (
        <div className="fixed top-16 left-4 right-4 z-50 rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/15 px-4 py-3 text-sm text-[var(--color-danger)] animate-scale-in" role="alert">
          {error}
        </div>
      )}

      {/* ── HOME ─────────────────────────────────────────────── */}
      {view === 'home' && (
        <main className="flex-1 flex flex-col gap-6 px-5 py-6 animate-fade-up">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by name or brand…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              aria-label="Search products"
              className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] py-3 pl-12 pr-4 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:outline-none transition-colors"
            />
          </div>

          {/* Search results */}
          {query.trim() && (
            <div className="space-y-2 animate-fade-in">
              {searching && <p className="text-xs text-[var(--color-text-muted)] py-4 text-center">Searching…</p>}
              {!searching && searchResults.length === 0 && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[var(--color-text-muted)]">No products found for "{query}"</p>
                </div>
              )}
              {searchResults.map(p => (
                <ProductCard key={p.upc} product={p} onSelect={() => { addScan(p); setProduct(p); setView('product'); }} compact />
              ))}
            </div>
          )}

          {/* Empty state — no search */}
          {!query.trim() && (
            <>
              {/* Scan button */}
              <button
                onClick={() => setView('scanner')}
                className="group relative flex w-full flex-col items-center gap-4 rounded-3xl bg-[var(--color-surface-raised)] p-8 text-center overflow-hidden transition-transform active:scale-[0.98]"
                aria-label="Open barcode scanner"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-accent)]/8 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[var(--color-accent)]/15 group-hover:bg-[var(--color-accent)]/25 transition-colors animate-pulse-glow">
                  <Zap className="h-8 w-8 text-[var(--color-accent)]" aria-hidden="true" />
                </div>
                <div className="relative">
                  <p className="text-base font-semibold">Scan a barcode</p>
                  <p className="mt-1 text-xs text-[var(--color-text-muted)]">Point your camera at a product barcode</p>
                </div>
              </button>

              {/* Stats */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[var(--color-surface-raised)] p-4">
                  <p className="text-2xl font-bold text-[var(--color-accent)]">{history.length}</p>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">Scans today</p>
                </div>
                <div className="rounded-2xl bg-[var(--color-surface-raised)] p-4">
                  <p className="text-2xl font-bold text-[var(--color-accent)]">{favorites.size}</p>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">Saved products</p>
                </div>
              </div>

              {/* Recent scans */}
              {history.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">Recent</p>
                  {history.slice(0, 3).map(p => (
                    <ProductCard
                      key={p.upc}
                      product={p}
                      onSelect={() => { setProduct(p); setView('product'); }}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </main>
      )}

      {/* ── SCANNER ──────────────────────────────────────────── */}
      {view === 'scanner' && (
        <Scanner
          onDetected={handleProductFound}
          onClose={() => setView('home')}
        />
      )}

      {/* ── PRODUCT DETAIL ───────────────────────────────────── */}
      {view === 'product' && product && (
        <ProductDetail product={product} onClose={() => setView('home')} />
      )}

      {/* ── HISTORY ──────────────────────────────────────────── */}
      {view === 'history' && (
        <main className="flex-1 flex flex-col gap-4 px-5 py-6 animate-fade-up">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Scan History</h2>
            {history.length > 0 && (
              <button
                onClick={clearHistory}
                className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-danger)] transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Clear all
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <History className="h-12 w-12 text-[var(--color-text-muted)]/25 mb-4" aria-hidden="true" />
              <p className="text-sm font-medium text-[var(--color-text-secondary)]">No scans yet</p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">Scan your first product to get started</p>
              <button
                onClick={() => setView('scanner')}
                className="mt-6 flex items-center gap-2 rounded-2xl bg-[var(--color-accent)] px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-[var(--color-accent-muted)]"
              >
                <Zap className="h-4 w-4" aria-hidden="true" /> Start Scanning
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {history.map(p => (
                <ProductCard
                  key={p.upc}
                  product={p}
                  onSelect={() => { setProduct(p); setView('product'); }}
                  onRemove={() => removeFromHistory(p.upc)}
                />
              ))}
            </div>
          )}
        </main>
      )}

      {/* ── FAVORITES ─────────────────────────────────────────── */}
      {view === 'favorites' && (
        <main className="flex-1 flex flex-col gap-4 px-5 py-6 animate-fade-up">
          <h2 className="text-base font-semibold">Saved Products</h2>

          {favorites.size === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Heart className="h-12 w-12 text-[var(--color-text-muted)]/25 mb-4" aria-hidden="true" />
              <p className="text-sm font-medium text-[var(--color-text-secondary)]">No saved products</p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">Tap the heart icon on any product to save it</p>
            </div>
          ) : (
            <div className="space-y-2">
              {Array.from(favorites.values()).map(p => (
                <ProductCard
                  key={p.upc}
                  product={p}
                  onSelect={() => { setProduct(p); setView('product'); }}
                  onUnfav={() => toggleFavorite(p.upc)}
                  showUnfav
                />
              ))}
            </div>
          )}
        </main>
      )}
    </div>
  );
}

// ── Product Card ─────────────────────────────────────────────────────────────

interface ProductCardProps {
  product: Product;
  onSelect: () => void;
  compact?: boolean;
  onRemove?: () => void;
  onUnfav?: () => void;
  showUnfav?: boolean;
}

function ProductCard({ product, onSelect, compact = false, onRemove, onUnfav, showUnfav = false }: ProductCardProps) {
  const score = calcHealthScore(product);
  const allergens = detectAllergens(product.ingredients);
  const hasAllergens = allergens.some(a => a.severity === 'major');

  return (
    <button
      onClick={onSelect}
      className="group flex w-full items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-left transition-all hover:border-[var(--color-accent)]/40 hover:bg-[var(--color-surface-raised)] animate-fade-up"
    >
      {/* Grade badge */}
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black"
        style={{ background: `${score.color}18`, color: score.color }}
        aria-label={`Health grade ${score.grade}`}
      >
        {score.grade}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-semibold leading-tight">{product.description || product.brandName || 'Unknown Product'}</p>
          {hasAllergens && (
            <span className="shrink-0 rounded-full bg-[var(--color-danger)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-danger)]" aria-label="Contains allergens">⚠</span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-2">
          {product.brandName && (
            <span className="text-xs text-[var(--color-text-muted)] truncate">{product.brandName}</span>
          )}
          {product.calories != null && (
            <span className="shrink-0 text-xs tabular-nums text-[var(--color-text-secondary)]">
              {product.calories} kcal
            </span>
          )}
        </div>
      </div>

      {/* Action buttons */}
      {(onRemove || onUnfav || showUnfav) && (
        <div className="shrink-0 flex gap-1" onClick={e => e.stopPropagation()}>
          {onUnfav && (
            <button
              onClick={onUnfav}
              aria-label="Remove from favorites"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-accent)] hover:bg-[var(--color-accent)]/10 transition-colors"
            >
              <Heart className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            </button>
          )}
          {onRemove && (
            <button
              onClick={onRemove}
              aria-label="Remove from history"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-danger)]/10 hover:text-[var(--color-danger)] transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {!compact && (
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] group-hover:text-[var(--color-accent)] transition-colors" aria-hidden="true" />
      )}
    </button>
  );
}