export interface ProductRequest {
  name: string;
  description: string;
  fullDescription: string;
  label: string;
  active: boolean;
  categoryId: number;
  brandId?: number | null;
}