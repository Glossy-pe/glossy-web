import { OrderStatusResponse } from './order-status-response.model';

export interface OrderSummary {
  id: number;
  orderCode: string;
  customerId: number | null;
  customerName: string;
  customerAlias: string | null;
  customerAddress: string | null;
  size: string | null;
  dni: string | null;
  shipper: string | null;
  description: string | null;
  orderStatusId: number | null;
  orderStatus: OrderStatusResponse | null;
  createdAt: string;
  scheduledSendAt: string | null;
  total: number;
  totalQuantity: number;
  packedQuantity: number;
  paidAmount: number;
}
