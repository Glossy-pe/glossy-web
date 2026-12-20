import { Audience } from '../../products/config/product-view.config';

export interface CartLine {
  key: string;
  productId: number;
  productName: string;
  productSlug: string;
  variantId: number;
  toneName: string;
  price: number;
  regularPrice?: number | null;
  saleTemplateId?: number | null;
  templateName?: string | null;
  quantity: number;
  stock: number;
  imageUrl: string | null;
  audience: Audience;
}
