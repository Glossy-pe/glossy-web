export interface OrderItemRequest {
  productVariantId: number;
  orderId: number;
  quantity: number;
  isPaid: boolean;
  isPacked: boolean;
  amountPaid: number | null;
  unitPrice: number | null;
}

export interface OrderItemBatchUpdateItem extends OrderItemRequest {
  id: number;
}

export interface OrderItemBatchRequest {
  deleteIds: number[];
  update: OrderItemBatchUpdateItem[];
  create: OrderItemRequest[];
}