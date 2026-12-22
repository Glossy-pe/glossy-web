import { OrderResponseFull } from '../../orders/models/order-response-full.model';

export interface CustomerRequest {
  name: string;
  alias: string;
  address: string;
  dni: string;
  guestAccountUsername?: string | null;
  guestAccountEmail?: string | null;
}

export interface CustomerResponse {
  id: number;
  name: string;
  alias: string;
  address: string;
  dni: string;
  guestAccountUsername?: string | null;
  guestAccountEmail?: string | null;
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
  guestAccountUsername?: string | null;
  guestAccountEmail?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  orders: OrderResponseFull[];
}
