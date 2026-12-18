import { VariantResponseFull } from "../../variants/models/variant-response.full.mode";
import { ProductImageResponse } from "./product-image-response.model";


export interface SaleTemplateItem {
  variantId: number;
  toneName: string;
  quantity: number;
}

export interface SaleTemplate {
  id: number;
  name: string;
  unitPrice: number;
  totalUnits: number;
  totalPrice: number;
  referencePrice: number;
  discount: number;
  discountPercent: number;
  items: SaleTemplateItem[];
}

export interface ProductResponseFull {
  id: number;
  name: string;
  description: string;
  fullDescription: string;
  label: string;
  active: boolean;
  categoryId: number;
  brandId?: number | null;
  variants: VariantResponseFull[];
  images: ProductImageResponse[];
  saleTemplates?: SaleTemplate[] | null;
}
