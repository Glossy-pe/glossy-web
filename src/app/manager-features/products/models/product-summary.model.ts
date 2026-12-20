export interface ProductSummary {
  id: number;
  name: string;
  description: string | null;
  label: string | null;
  active: boolean;
  categoryId: number | null;
  mainImageUrl: string | null;
  minPrice: number | null;
  totalStock: number;
  variantCount: number;
}
