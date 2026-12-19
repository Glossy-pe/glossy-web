import { VariantImageResponse } from "./variant-image-response.model";

export interface VariantResponseFull {
  id: number;
  toneName: string;
  toneCode: string;
  cost: number;
  price: number;
  regularPrice?: number;
  discountPercent?: number;
  stock: number;
  position: number;
  active: boolean;
  productId: number;
  images: VariantImageResponse[];
}
