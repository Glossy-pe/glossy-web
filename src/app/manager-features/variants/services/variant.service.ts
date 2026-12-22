import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { VariantResponse } from '../models/variant-response';
import { VariantRequest } from '../models/variant.request';
import { VariantQueryProjection } from '../models/variant-query-projection.model';
import { VariantStockHistory } from '../models/variant-stock-history.model';

export interface VariantStockRemovalRequest {
  variantId: number;
  quantity: number;
  reason: 'LOST' | 'DAMAGED' | 'OTHER';
  notes?: string;
}

export interface VariantStockFoundRequest {
  variantId: number;
  quantity: number;
  notes?: string;
}

export interface VariantDiscountRequest {
  discountPercent: number;
  discountStartAt?: string | null;
  discountEndAt?: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class VariantService {
  private readonly baseUrl = `${environment.apiUrl}/api/manager/variants`;

  constructor(private http: HttpClient) {}

  getAll(): Observable<VariantResponse[]> {
    return this.http.get<VariantResponse[]>(this.baseUrl);
  }

  getById(id: number): Observable<VariantResponse> {
    return this.http.get<VariantResponse>(`${this.baseUrl}/${id}`);
  }

  getQueryProjectionDetailById(id: number): Observable<VariantQueryProjection> {
    return this.http.get<VariantQueryProjection>(`${this.baseUrl}/query-projection/${id}`);
  }

  getByProductId(id: number): Observable<VariantResponse[]> {
    return this.http.get<VariantResponse[]>(`${environment.apiUrl}/api/manager/products/${id}/variants`);
  }

  getStockHistory(productId: number): Observable<VariantStockHistory> {
    return this.http.get<VariantStockHistory>(`${this.baseUrl}/stock-history/${productId}`);
  }

  removeStockUnits(productId: number, request: VariantStockRemovalRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/stock-history/${productId}/remove`, request);
  }

  restoreFoundStockUnits(productId: number, request: VariantStockFoundRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/stock-history/${productId}/found`, request);
  }

  deleteStockBatch(productId: number, batchId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/stock-history/${productId}/batches/${batchId}`);
  }

  bulkDeleteStockBatches(
    productId: number,
    batchIds: number[]
  ): Observable<{ deletedBatches: number; skippedBatches: number }> {
    return this.http.post<{ deletedBatches: number; skippedBatches: number }>(
      `${this.baseUrl}/stock-history/${productId}/batches/bulk-delete`,
      { batchIds }
    );
  }

  deleteStockUnit(productId: number, unitId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/stock-history/${productId}/units/${unitId}`);
  }

  bulkDeleteStockUnits(
    productId: number,
    payload: { unitIds?: number[]; quantitiesByVariant?: Record<number, number> }
  ): Observable<{ deletedUnits: number; skippedUnits: number }> {
    return this.http.post<{ deletedUnits: number; skippedUnits: number }>(
      `${this.baseUrl}/stock-history/${productId}/units/bulk-delete`,
      payload
    );
  }

  linkOrdersToBoxes(productId: number): Observable<{ unitsCount: number; batchesCount: number }> {
    return this.http.post<{ unitsCount: number; batchesCount: number }>(`${this.baseUrl}/stock-history/${productId}/link-orders`, {});
  }

  unlinkOrdersFromBoxes(productId: number): Observable<{ unitsCount: number; batchesCount: number }> {
    return this.http.post<{ unitsCount: number; batchesCount: number }>(`${this.baseUrl}/stock-history/${productId}/unlink-orders`, {});
  }

  saveDiscount(variantId: number, request: VariantDiscountRequest): Observable<VariantResponse> {
    return this.http.put<VariantResponse>(`${this.baseUrl}/${variantId}/discount`, request);
  }

  create(request: VariantRequest): Observable<VariantResponse> {
    return this.http.post<VariantResponse>(this.baseUrl, request);
  }

  update(
    id: number,
    request: VariantRequest
  ): Observable<VariantResponse> {
    return this.http.put<VariantResponse>(
      `${this.baseUrl}/${id}`,
      request
    );
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }


}
