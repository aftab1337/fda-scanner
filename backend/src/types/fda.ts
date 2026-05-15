export interface BrandedFood {
  id?: number;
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
  updatedAt?: string;
}

export interface FdcApiResponse {
  fdcId: number;
  description: string;
  brandOwner?: string;
  brandName?: string;
  gtinUpc?: string;
  ingredients?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  labelNutrients?: {
    calories?: { value: number };
    totalFat?: { value: number };
    saturatedFat?: { value: number };
    transFat?: { value: number };
    cholesterol?: { value: number };
    sodium?: { value: number };
    totalCarbohydrate?: { value: number };
    dietaryFiber?: { value: number };
    totalSugars?: { value: number };
    addedSugars?: { value: number };
    protein?: { value: number };
    vitaminD?: { value: number };
    calcium?: { value: number };
    iron?: { value: number };
    potassium?: { value: number };
  };
}