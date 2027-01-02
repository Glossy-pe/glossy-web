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

export interface CatalogPdfPendingItem {
  id: number;
  name: string;
  category_name?: string;
}

export interface CatalogPdfMissingImage {
  product_id: number;
  product_name: string;
  category_name?: string;
  variant_id: number;
  tone_name: string;
}

export interface CatalogPdfCategory {
  slug: string;
  name: string;
  filename: string;
  public_url?: string | null;
  products_count: number;
  brands?: string[];
  labels?: string[];
  pages?: number | null;
  pdf_size_mb?: number | null;
  needs_update?: boolean;
}

export interface CatalogPdfJob {
  job_id?: string;
  env?: 'local' | 'prod';
  status: 'IDLE' | 'RUNNING' | 'COMPLETED' | 'UP_TO_DATE' | 'CANCELLED' | 'FAILED';
  phase?: string;
  current_category?: string | null;
  completed_categories?: number;
  total_categories?: number;
  downloaded_images?: number;
  total_images?: number;
  started_at?: string | null;
  finished_at?: string | null;
  error?: string | null;
  cancel_requested?: boolean;
  summary?: CatalogPdfStatus | null;
}

export interface CatalogPdfIntroPage {
  slot: 1 | 2;
  custom: boolean;
  filename: string;
  hash: string;
  updated_at?: string | null;
  url?: string | null;
}

export interface CatalogPdfStatus {
  status: string;
  env?: 'local' | 'prod';
  intro_pages?: {
    page1: CatalogPdfIntroPage;
    page2: CatalogPdfIntroPage;
  };
  message?: string;
  folder_url?: string | null;
  public_url?: string | null;
  last_generated_at?: string | null;
  products_count: number;
  categories_count: number;
  total_pages?: number | null;
  local_folder?: string;
  pdf_exists?: boolean;
  pending_count: number;
  dirty_categories_count?: number;
  updated_categories?: string[];
  categories?: CatalogPdfCategory[];
  to_add?: CatalogPdfPendingItem[];
  to_update?: CatalogPdfPendingItem[];
  to_remove?: CatalogPdfPendingItem[];
  missing_images_count: number;
  missing_images?: CatalogPdfMissingImage[];
  job?: CatalogPdfJob | null;
}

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
    templateFilter?: 'with' | 'without',
    brandIds?: number[],
    minPrice?: number | null,
    maxPrice?: number | null,
    facetIds?: number[],
    active?: boolean | null
  ): Observable<PageResponse<ProductSummary>> {
    const params: Record<string, string | number | boolean | number[]> = { page, size };
    if (categoryId != null) params['categoryId'] = categoryId;
    if (q?.trim()) params['q'] = q.trim();
    if (sort) params['sort'] = sort;
    if (missingBoxConfig) params['missingBoxConfig'] = true;
    if (templateFilter) params['templateFilter'] = templateFilter;
    if (brandIds && brandIds.length > 0) params['brandIds'] = brandIds;
    if (minPrice != null) params['minPrice'] = minPrice;
    if (maxPrice != null) params['maxPrice'] = maxPrice;
    if (facetIds && facetIds.length > 0) params['facetIds'] = facetIds;
    if (active != null) params['active'] = active;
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

  searchForPicker(q?: string, brandId?: number, categoryId?: number, limit = 8): Observable<ProductPickerItem[]> {
    const params: Record<string, string | number> = { limit };
    if (q?.trim()) params['q'] = q.trim();
    if (brandId !== undefined) params['brandId'] = brandId;
    if (categoryId !== undefined) params['categoryId'] = categoryId;
    return this.http.get<ProductPickerItem[]>(`${this.baseUrl}/picker`, { params });
  }

  getVariantsBatch(productIds: number[]): Observable<Record<number, ProductPickerVariant[]>> {
    return this.http.get<Record<number, ProductPickerVariant[]>>(`${this.baseUrl}/variants/batch`, {
      params: { productIds: productIds.join(',') },
    });
  }

  getCatalogPdfStatus(env: 'local' | 'prod' = 'prod'): Observable<CatalogPdfStatus> {
    return this.http.get<CatalogPdfStatus>(`${environment.apiUrl}/api/manager/catalog-pdf/status`, {
      params: { env },
    });
  }

  getCatalogPdfJob(env: 'local' | 'prod' = 'prod'): Observable<CatalogPdfJob> {
    return this.http.get<CatalogPdfJob>(`${environment.apiUrl}/api/manager/catalog-pdf/job`, {
      params: { env },
    });
  }

  generateCatalogPdf(
    env: 'local' | 'prod' = 'prod',
    force = false,
    categories?: string[],
  ): Observable<{ status: string; message?: string; job?: CatalogPdfJob }> {
    const params: Record<string, string | boolean | string[]> = { env, force };
    if (categories && categories.length > 0) {
      params['categories'] = categories;
    }
    return this.http.post<{ status: string; message?: string; job?: CatalogPdfJob }>(
      `${environment.apiUrl}/api/manager/catalog-pdf/generate`,
      {},
      { params },
    );
  }

  cancelCatalogPdf(env: 'local' | 'prod' = 'prod'): Observable<CatalogPdfJob> {
    return this.http.post<CatalogPdfJob>(
      `${environment.apiUrl}/api/manager/catalog-pdf/cancel`,
      {},
      { params: { env } },
    );
  }

  resetCatalogPdf(env: 'local' | 'prod' = 'prod'): Observable<{ status: string; deleted_count: number; message?: string }> {
    return this.http.delete<{ status: string; deleted_count: number; message?: string }>(
      `${environment.apiUrl}/api/manager/catalog-pdf/reset`,
      { params: { env } },
    );
  }

  uploadCatalogIntroPdf(
    slot: 1 | 2,
    file: File,
    env: 'local' | 'prod' = 'prod',
  ): Observable<{ status: string; message?: string; intro_pages?: { page1: CatalogPdfIntroPage; page2: CatalogPdfIntroPage } }> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return this.http.post<{ status: string; message?: string; intro_pages?: { page1: CatalogPdfIntroPage; page2: CatalogPdfIntroPage } }>(
      `${environment.apiUrl}/api/manager/catalog-pdf/intro/${slot}`,
      formData,
      { params: { env } },
    );
  }

  resetCatalogIntroPdf(
    slot: 1 | 2,
    env: 'local' | 'prod' = 'prod',
  ): Observable<{ status: string; message?: string; intro_pages?: { page1: CatalogPdfIntroPage; page2: CatalogPdfIntroPage } }> {
    return this.http.delete<{ status: string; message?: string; intro_pages?: { page1: CatalogPdfIntroPage; page2: CatalogPdfIntroPage } }>(
      `${environment.apiUrl}/api/manager/catalog-pdf/intro/${slot}`,
      { params: { env } },
    );
  }
}
