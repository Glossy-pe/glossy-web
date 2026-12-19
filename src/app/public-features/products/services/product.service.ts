import { Injectable } from "@angular/core";
import { HttpClient, HttpParams } from "@angular/common/http";
import { catchError, Observable, shareReplay, throwError } from "rxjs";
import { PageResponse } from "../../../../shared/models/page-response.model";
import { environment } from "../../../../environments/environment";
import { ProductResponseFull } from "../models/product-response-full.model";
import { Audience } from "../config/product-view.config";

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly baseUrl = `${environment.apiUrl}/api/guest/products`;
  private static readonly DETAIL_TTL_MS = 60_000;

  // clave: `${audience}:${id}` → no mezcla precios retail/mayorista
  private detailCache = new Map<string, { at: number; req$: Observable<ProductResponseFull> }>();

  constructor(private http: HttpClient) {}

  getAllProducts(
    page: number = 0,
    size: number = 10,
    categoryId?: number,
    sort?: string,
    audience: Audience = 'retail',
    facetIds: number[] = [],
    filters?: { brandIds?: number[]; minPrice?: number | null; maxPrice?: number | null; minRating?: number | null },
  ): Observable<PageResponse<ProductResponseFull>> {
    let params = new HttpParams()
      .set('page', page)
      .set('size', size)
      .set('audience', audience);
    if (categoryId != null) params = params.set('categoryId', categoryId);
    if (sort)               params = params.set('sort', sort);
    facetIds.forEach(id => params = params.append('facetIds', String(id)));
    filters?.brandIds?.forEach(id => params = params.append('brandIds', String(id)));
    if (filters?.minPrice != null) params = params.set('minPrice', String(filters.minPrice));
    if (filters?.maxPrice != null) params = params.set('maxPrice', String(filters.maxPrice));
    if (filters?.minRating != null) params = params.set('minRating', String(filters.minRating));
    return this.http.get<PageResponse<ProductResponseFull>>(`${this.baseUrl}/full`, { params });
  }

  search(
    q: string,
    categoryId?: number,
    active?: boolean,
    audience: Audience = 'retail',
    facetIds: number[] = [],
    filters?: { brandIds?: number[]; minPrice?: number | null; maxPrice?: number | null; minRating?: number | null },
  ): Observable<ProductResponseFull[]> {
    let params = new HttpParams()
      .set('q', q)
      .set('audience', audience);
    if (categoryId != null)  params = params.set('categoryId', categoryId);
    if (active !== undefined) params = params.set('active', active);
    facetIds.forEach(id => params = params.append('facetIds', String(id)));
    filters?.brandIds?.forEach(id => params = params.append('brandIds', String(id)));
    if (filters?.minPrice != null) params = params.set('minPrice', String(filters.minPrice));
    if (filters?.maxPrice != null) params = params.set('maxPrice', String(filters.maxPrice));
    if (filters?.minRating != null) params = params.set('minRating', String(filters.minRating));
    return this.http.get<ProductResponseFull[]>(`${this.baseUrl}/search`, { params });
  }

  getById(id: number, audience: Audience = 'retail'): Observable<ProductResponseFull> {
    const params = new HttpParams().set('audience', audience);
    return this.http.get<ProductResponseFull>(`${this.baseUrl}/${id}`, { params });
  }

  getByIdCached(id: number, audience: Audience = 'retail'): Observable<ProductResponseFull> {
    const key = `${audience}:${id}`;
    const hit = this.detailCache.get(key);
    if (hit && Date.now() - hit.at < ProductService.DETAIL_TTL_MS) return hit.req$;

    const req$ = this.getById(id, audience).pipe(
      catchError(err => {
        this.detailCache.delete(key);   // no cachear errores
        return throwError(() => err);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.detailCache.set(key, { at: Date.now(), req$ });
    return req$;
  }
}
