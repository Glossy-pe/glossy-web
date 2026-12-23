import { Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { OrderResponseFull } from '../models/order-response-full.model';
import { Observable } from 'rxjs';

export interface GuestQuoteOrderResponse {
  id: number;
  orderCode: string;
  publicToken: string;
  total: number;
  expiresAt: string;
}

export interface ActiveWebDiscountResponse {
  active: boolean;
  id?: number;
  name?: string;
  kind?: string;
  percent?: number;
  startsAt?: string;
  endsAt?: string;
  terms?: string;
}

export interface CouponValidationResponse {
  couponId: number;
  code: string;
  name: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  discountAmount: number;
  finalTotal: number;
  terms?: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class OrderService {
  private readonly baseUrl = `${environment.apiUrl}/api/guest/orders`;
  private readonly discountsBaseUrl = `${environment.apiUrl}/api/guest/discounts`;
  private readonly statusBaseUrl = `${environment.apiUrl}/api/guest/order-status`;

  constructor(private http: HttpClient) {}

  getActiveWebDiscount(): Observable<ActiveWebDiscountResponse> {
    return this.http.get<ActiveWebDiscountResponse>(`${this.discountsBaseUrl}/active-web`);
  }

  validateCoupon(code: string, subtotal: number): Observable<CouponValidationResponse> {
    return this.http.post<CouponValidationResponse>(`${this.discountsBaseUrl}/validate-coupon`, {
      code,
      subtotal,
    });
  }

  getMyOrders(accessToken: string): Observable<OrderResponseFull[]> {
    const headers = new HttpHeaders({ Authorization: `Bearer ${accessToken}` });
    return this.http.get<OrderResponseFull[]>(`${this.baseUrl}/my-orders`, { headers });
  }

  getFullById(id: number): Observable<OrderResponseFull> {
    return this.http.get<OrderResponseFull>(`${this.baseUrl}/full/${id}`);
  }

  getFullByToken(token: string): Observable<OrderResponseFull> {
    return this.http.get<OrderResponseFull>(`${this.baseUrl}/by-token/${token}`);
  }

  createQuoteOrder(
    items: { productVariantId: number; quantity: number; saleTemplateId?: number | null }[],
    accessToken?: string,
    couponCode?: string | null
  ): Observable<GuestQuoteOrderResponse> {
    const headers = accessToken ? new HttpHeaders({ Authorization: `Bearer ${accessToken}` }) : undefined;
    return this.http.post<GuestQuoteOrderResponse>(
      `${this.baseUrl}/quote`,
      { items, couponCode: couponCode?.trim() || null },
      { headers }
    );
  }
}
