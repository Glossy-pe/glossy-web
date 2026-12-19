export interface OrderHistoryEvent {
  id: number;
  orderId: number;
  eventType: string;
  orderItemId: number | null;
  occurredAt: string;
  details: string | null;
}
