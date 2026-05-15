import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product } from '../lib/api';

export interface ScannedProduct extends Product {
  scannedAt: number; // epoch ms
  note?: string;
}

interface ScanStore {
  history: ScannedProduct[];
  favorites: Map<string, ScannedProduct>;

  // Actions
  addScan: (product: Product) => void;
  toggleFavorite: (upc: string) => void;
  removeFromHistory: (upc: string) => void;
  clearHistory: () => void;
  isFavorite: (upc: string) => boolean;
}

export const useScanStore = create<ScanStore>()(
  persist(
    (set, get) => ({
      history: [],
      favorites: new Map(),

      addScan: (product: Product) => {
        const entry: ScannedProduct = { ...product, scannedAt: Date.now() };
        set(state => {
          const filtered = state.history.filter(h => h.upc !== product.upc);
          return { history: [entry, ...filtered].slice(0, 50) };
        });
      },

      toggleFavorite: (upc: string) => {
        set(state => {
          const favs = new Map(state.favorites);
          if (favs.has(upc)) favs.delete(upc);
          else {
            const fromHistory = state.history.find(h => h.upc === upc);
            if (fromHistory) favs.set(upc, fromHistory);
          }
          return { favorites: favs };
        });
      },

      removeFromHistory: (upc: string) => {
        set(state => ({ history: state.history.filter(h => h.upc !== upc) }));
      },

      clearHistory: () => set({ history: [] }),

      isFavorite: (upc: string) => get().favorites.has(upc),
    }),
    {
      name: 'fda-scanner-store',
      partialize: state => ({
        history: state.history,
        // Map is serialized as array of entries
        favorites: Array.from(state.favorites.entries()),
      }),
      merge: (persisted: unknown, current) => {
        const saved = persisted as { favorites?: [string, ScannedProduct][] } | undefined;
        const favorites = new Map<string, ScannedProduct>(saved?.favorites ?? []);
        return { ...current, favorites };
      },
    }
  )
);