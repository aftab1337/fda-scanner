const BASE = '/api';

export interface Product {
  id: number;
  fdcId: number;
  description: string;
  brandOwner: string | null;
  brandName: string | null;
  subbrandName: string | null;
  upc: string;
  ingredients: string | null;
  servingSize: number | null;
  servingSizeUnit: string | null;
  calories: number | null;
  totalFat: number | null;
  saturatedFat: number | null;
  transFat: number | null;
  cholesterol: number | null;
  sodium: number | null;
  totalCarbs: number | null;
  dietaryFiber: number | null;
  totalSugars: number | null;
  addedSugars: number | null;
  protein: number | null;
  vitaminD: number | null;
  calcium: number | null;
  iron: number | null;
  potassium: number | null;
  marketplace: string | null;
  dataType: string | null;
  publicationDate: string | null;
}

interface ApiResponse<T> {
  status: string;
  data: T;
  count?: number;
}

export async function searchProducts(q: string, limit = 20): Promise<Product[]> {
  const res = await fetch(`${BASE}/products/search?q=${encodeURIComponent(q)}&limit=${limit}`);
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  const data: ApiResponse<Product[]> = await res.json();
  return data.data ?? [];
}

export async function getProductByUpc(upc: string): Promise<Product> {
  const res = await fetch(`${BASE}/products/${upc}`);
  if (!res.ok) throw new Error(`Product not found: ${res.status}`);
  const data: ApiResponse<Product> = await res.json();
  return data.data;
}

export async function getHealth(): Promise<{ products: number }> {
  const res = await fetch(`${BASE}/health`);
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}