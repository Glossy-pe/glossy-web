import { OrderResponseFull } from '../../orders/models/order-response-full.model';

export interface CustomerRequest {
  name: string;
  alias: string;
  address: string;
  dni: string;
}

export interface CustomerResponse {
  id: number;
  name: string;
  alias: string;
  address: string;
  dni: string;
  ordersCount?: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CustomerDetailResponse {
  id: number;
  name: string;
  alias: string;
  address: string;
  dni: string;
  createdAt: string | null;
  updatedAt: string | null;
  orders: OrderResponseFull[];
}
