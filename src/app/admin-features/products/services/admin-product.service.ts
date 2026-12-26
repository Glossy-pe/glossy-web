import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResponse } from '../../../../shared/models/page-response.model';
import { AdminProductSummary } from '../models/admin-product.model';

export type AdminProductStatusFilter = 'deleted' | 'all' | 'active';

@Injectable({
  providedIn: 'root',
})
export class AdminProductService {
  private readonly baseUrl = `${environment.apiUrl}/api/admin/products`;

  constructor(private http: HttpClient) {}

  getProducts(
    page = 0,
    size = 12,
    status: AdminProductStatusFilter = 'deleted',
    q?: string
  ): Observable<PageResponse<AdminProductSummary>> {
    const params: Record<string, string | number> = { page, size, status };
    if (q?.trim()) params['q'] = q.trim();
    return this.http.get<PageResponse<AdminProductSummary>>(this.baseUrl, { params });
  }

  restore(id: number): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/${id}/restore`, {});
  }
}
