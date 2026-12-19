export interface VariantResponse {
  id: number;
  toneName: string;
  toneCode: string;
  cost: number;
  price: number;
  discountPercent?: number;
  discountStartAt?: string | null;
  discountEndAt?: string | null;
  stock: number;
  position: number | null;
  active: boolean;
  deleted?: boolean;
  productId: number;
}
