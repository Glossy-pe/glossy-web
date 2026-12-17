export interface OrderRequest {
  // userId: number;
  customerId?: number | null;
  customerName: string;
  customerAlias?: string;
  customerAddress: string;
  size: string;
  dni: string;
  shipper: string;
  description: string;
  orderCode: string;
  orderStatusId: number;
  costTotal: number;
  total: number;
  expiresAt: string | null;
  scheduledSendAt: string | null;
}