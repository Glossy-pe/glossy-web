export interface AdminProductSummary {
  id: number;
  name: string;
  description?: string | null;
  label?: string | null;
  active: boolean;
  deleted: boolean;
  deletedAt?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
  mainImageUrl?: string | null;
  minPrice?: number | null;
  totalStock: number;
  variantCount: number;
}
