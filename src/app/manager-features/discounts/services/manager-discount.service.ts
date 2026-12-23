import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type DiscountKind = 'GLOBAL' | 'WEB' | 'COUPON';
export type DiscountValueType = 'PERCENT' | 'FIXED';

export interface DiscountCampaign {
  id: number;
  name: string;
  kind: DiscountKind;
  code: string | null;
  discountType: DiscountValueType;
  discountValue: number;
  minOrderTotal: number | null;
  maxUses: number | null;
  usedCount: number;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  terms: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SaveDiscountCampaignRequest {
  name: string;
  kind: DiscountKind;
  code: string | null;
  discountType: DiscountValueType;
  discountValue: number;
  minOrderTotal: number | null;
  maxUses: number | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  terms: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class ManagerDiscountService {
  private readonly baseUrl = `${environment.apiUrl}/api/manager/discounts`;

  constructor(private http: HttpClient) {}

  listAll(): Observable<DiscountCampaign[]> {
    return this.http.get<DiscountCampaign[]>(this.baseUrl);
  }

  create(req: SaveDiscountCampaignRequest): Observable<DiscountCampaign> {
    return this.http.post<DiscountCampaign>(this.baseUrl, req);
  }

  update(id: number, req: SaveDiscountCampaignRequest): Observable<DiscountCampaign> {
    return this.http.put<DiscountCampaign>(`${this.baseUrl}/${id}`, req);
  }

  toggle(id: number): Observable<DiscountCampaign> {
    return this.http.patch<DiscountCampaign>(`${this.baseUrl}/${id}/toggle`, {});
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
