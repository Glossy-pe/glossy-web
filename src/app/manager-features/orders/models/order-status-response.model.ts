export interface OrderStatusResponse {
  id: number;
  code: string;
  description: string;
  hexColor: string;
  reservesStock?: boolean;
}

export interface OrderStockCheckItem {
  variantId: number;
  productName: string;
  toneName: string;
  requestedQuantity: number;
  availableStock: number;
  missingQuantity: number;
  available: boolean;
}

export interface OrderStockCheckResponse {
  allAvailable: boolean;
  items: OrderStockCheckItem[];
}
