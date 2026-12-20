import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, shareReplay, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { CatalogFiltersResponse, ProductFacetGroup } from '../models/product-facet.model';

@Injectable({ providedIn: 'root' })
export class ProductFacetService {
  private readonly guestUrl = `${environment.apiUrl}/api/guest/facets`;
  private readonly managerUrl = `${environment.apiUrl}/api/manager`;
  private managerGroups$?: Observable<ProductFacetGroup[]>;

  constructor(private http: HttpClient) {}

  getGuestGroups(categoryId?: number): Observable<ProductFacetGroup[]> {
    let params = new HttpParams();
    if (categoryId != null) params = params.set('categoryId', categoryId);
    return this.http.get<ProductFacetGroup[]>(this.guestUrl, { params });
  }

  getCatalogFilters(categoryId?: number): Observable<CatalogFiltersResponse> {
    let params = new HttpParams();
    if (categoryId != null) params = params.set('categoryId', categoryId);
    return this.http.get<CatalogFiltersResponse>(`${this.guestUrl}/filters`, { params });
  }

  getManagerGroups(): Observable<ProductFacetGroup[]> {
    if (!this.managerGroups$) {
      this.managerGroups$ = this.http
        .get<ProductFacetGroup[]>(`${this.managerUrl}/facets`)
        .pipe(shareReplay(1));
    }
    return this.managerGroups$;
  }

  invalidateManagerGroupsCache(): void {
    this.managerGroups$ = undefined;
  }

  createGroup(name: string): Observable<ProductFacetGroup> {
    return this.http
      .post<ProductFacetGroup>(`${this.managerUrl}/facets/groups`, { name })
      .pipe(tap(() => this.invalidateManagerGroupsCache()));
  }

  deleteGroup(groupId: number): Observable<void> {
    return this.http
      .delete<void>(`${this.managerUrl}/facets/groups/${groupId}`)
      .pipe(tap(() => this.invalidateManagerGroupsCache()));
  }

  getProductFacetIds(productId: number): Observable<number[]> {
    return this.http.get<number[]>(`${this.managerUrl}/products/${productId}/facets`);
  }

  saveProductFacets(productId: number, ids: number[]): Observable<void> {
    return this.http.put<void>(`${this.managerUrl}/products/${productId}/facets`, ids);
  }

  addValue(group: string, name: string): Observable<number> {
    return this.http
      .post<number>(`${this.managerUrl}/facets/${encodeURIComponent(group)}/values`, { name })
      .pipe(tap(() => this.invalidateManagerGroupsCache()));
  }

  deleteValue(valueId: number): Observable<void> {
    return this.http
      .delete<void>(`${this.managerUrl}/facets/values/${valueId}`)
      .pipe(tap(() => this.invalidateManagerGroupsCache()));
  }
}
