import { OrderItemResponseFull } from "../../order-items/models/order-item-response-full.model";
import { ManagerOrderItemResponseStructured } from "../../order-items/models/order-item-response-structured.model";
import { OrderStatusResponse } from "./order-status-response.model";

export interface OrderResponseFull {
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
  orderStatus: OrderStatusResponse | null;
  packed: boolean;
  paid: boolean;
  costTotal: number;
  total: number;
  publicToken: string;
  expiresAt: string | null;
  scheduledSendAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  items: ManagerOrderItemResponseStructured[];
}