export interface ProductPickerVariant {
  id: number;
  productId: number;
  toneName: string;
  toneCode: string | null;
  price: number;
  stock: number;
  position: number;
  active: boolean;
}

export interface ProductPickerItem {
  id: number;
  name: string;
  brandName: string;
  mainImageUrl: string | null;
  variants: ProductPickerVariant[];
}
