import { Audience } from '../../products/config/product-view.config';

export interface CartLine {
  key: string;
  productId: number;
  productName: string;
  productSlug: string;
  variantId: number;
  toneName: string;
  price: number;
  quantity: number;
  stock: number;
  imageUrl: string | null;
  audience: Audience;
}
