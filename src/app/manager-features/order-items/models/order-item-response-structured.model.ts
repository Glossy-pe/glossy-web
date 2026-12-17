export interface ManagerOrderItemResponseStructured {
  id: number;
  productVariantId: number;
  orderId: number;
  productName: string;
  toneName: string;
  quantity: number;
  price: number | null;
  definedPrice: number | null;
  amountPaid: number | null;
  isPacked: boolean;
  image: string;
}