import { ProductResponse } from '../../products/models/product-response.model';

export interface BrandRequest {
  name: string;
  description?: string;
  active?: boolean;
}

export interface BrandResponse {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
  productsCount?: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface BrandDetailResponse {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  products: ProductResponse[];
}
