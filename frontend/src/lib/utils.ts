import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number | null | undefined, decimals = 1): string {
  if (n == null) return '—';
  return n.toFixed(decimals);
}

export function calcDV(value: number, dailyValue: number): number {
  if (!dailyValue) return 0;
  return Math.round((value / dailyValue) * 100);
}