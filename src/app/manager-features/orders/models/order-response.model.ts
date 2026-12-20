import { OrderStatusResponse } from './order-status-response.model';

export interface OrderResponse {
  id: number;
  customerId: number | null;
  customerName: string;
  customerAlias: string;
  customerAddress: string;
  size: string;
  dni: string;
  shipper: string;
  description: string;
  orderCode: string;
  orderStatusId: number;
  orderStatus?: OrderStatusResponse | null;
  costTotal: number;
  total: number;
  publicToken: string;
  expiresAt: string | null;
  scheduledSendAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}