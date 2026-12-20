export interface OrderHistoryEvent {
  id: number;
  orderId: number;
  eventType: string;
  orderItemId: number | null;
  productId: number | null;
  productName: string | null;
  toneName: string | null;
  occurredAt: string;
  details: string | null;
}
