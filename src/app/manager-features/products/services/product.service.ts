import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

import { ProductResponse } from '../models/product-response.model';
import { ProductRequest } from '../models/product-request.model';
import { PageResponse } from '../../../../shared/models/page-response.model';
import { ProductResponseFull } from '../models/product-response-full.model';
import { ProductSummary } from '../models/product-summary.model';
import { ProductPickerItem, ProductPickerVariant } from '../models/product-picker.model';
import { VariantResponse } from '../../variants/models/variant-response';

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly baseUrl = `${environment.apiUrl}/api/manager/products`;

  constructor(private http: HttpClient) {}

  // getAllProducts(page: number = 0, size: number = 10): Observable<PageResponse<ProductResponseFull>> {
  //     return this.http.get<PageResponse<ProductResponseFull>>(this.baseUrl, {
  //       params: { page, size }
  //     });
  // }

  getAllProducts(
    page: number = 0,
    size: number = 10,
    categoryId?: number,
    sort?: string
  ): Observable<PageResponse<ProductResponseFull>> {
    let params: any = { page, size };
    if (categoryId != null) params.categoryId = categoryId;
    if (sort)              params.sort = sort;
    return this.http.get<PageResponse<ProductResponseFull>>(this.baseUrl, { params });
  }

  getSummaries(
    page: number = 0,
    size: number = 12,
    categoryId?: number,
    q?: string,
    sort?: string,
    missingBoxConfig?: boolean,
    templateFilter?: 'with' | 'without'
  ): Observable<PageResponse<ProductSummary>> {
    const params: Record<string, string | number | boolean> = { page, size };
    if (categoryId != null) params['categoryId'] = categoryId;
    if (q?.trim()) params['q'] = q.trim();
    if (sort) params['sort'] = sort;
    if (missingBoxConfig) params['missingBoxConfig'] = true;
    if (templateFilter) params['templateFilter'] = templateFilter;
    return this.http.get<PageResponse<ProductSummary>>(`${this.baseUrl}/summary`, { params });
  }


  getById(id: number): Observable<ProductResponse> {
    return this.http.get<ProductResponse>(`${this.baseUrl}/${id}`);
  }

  getVariants(productId: number): Observable<VariantResponse[]> {
    return this.http.get<VariantResponse[]>(`${this.baseUrl}/${productId}/variants`);
  }

  create(request: ProductRequest): Observable<ProductResponse> {
    return this.http.post<ProductResponse>(this.baseUrl, request);
  }

  update(
    id: number,
    request: ProductRequest
  ): Observable<ProductResponse> {
    return this.http.put<ProductResponse>(
      `${this.baseUrl}/${id}`,
      request
    );
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  search(
    q: string,
    categoryId?: number,
    active?: boolean,
    brandId?: number
  ): Observable<ProductResponseFull[]> {
    const params: Record<string, string | number | boolean> = {};
    if (q?.trim()) params['q'] = q.trim();
    if (categoryId !== undefined) params['categoryId'] = categoryId;
    if (active !== undefined) params['active'] = active;
    if (brandId !== undefined) params['brandId'] = brandId;
    return this.http.get<ProductResponseFull[]>(`${this.baseUrl}/search`, { params });
  }

  getRecentOrdered(limit = 8, brandId?: number): Observable<ProductResponseFull[]> {
    const params: Record<string, number> = { limit };
    if (brandId !== undefined) params['brandId'] = brandId;
    return this.http.get<ProductResponseFull[]>(`${this.baseUrl}/recent-ordered`, { params });
  }

  searchForPicker(q?: string, brandId?: number, limit = 8): Observable<ProductPickerItem[]> {
    const params: Record<string, string | number> = { limit };
    if (q?.trim()) params['q'] = q.trim();
    if (brandId !== undefined) params['brandId'] = brandId;
    return this.http.get<ProductPickerItem[]>(`${this.baseUrl}/picker`, { params });
  }

  getVariantsBatch(productIds: number[]): Observable<Record<number, ProductPickerVariant[]>> {
    return this.http.get<Record<number, ProductPickerVariant[]>>(`${this.baseUrl}/variants/batch`, {
      params: { productIds: productIds.join(',') },
    });
  }
}
