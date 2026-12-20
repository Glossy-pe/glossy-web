import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BrandDetailResponse, BrandRequest, BrandResponse } from '../models/brand.model';

@Injectable({
  providedIn: 'root',
})
export class BrandService {
  private readonly baseUrl = `${environment.apiUrl}/api/manager/brands`;
  private all$?: Observable<BrandResponse[]>;

  constructor(private http: HttpClient) {}

  getAll(): Observable<BrandResponse[]> {
    if (!this.all$) {
      this.all$ = this.http.get<BrandResponse[]>(this.baseUrl).pipe(shareReplay(1));
    }
    return this.all$;
  }

  invalidateCache(): void {
    this.all$ = undefined;
  }

  getById(id: number): Observable<BrandDetailResponse> {
    return this.http.get<BrandDetailResponse>(`${this.baseUrl}/${id}`);
  }

  create(request: BrandRequest): Observable<BrandResponse> {
    return this.http.post<BrandResponse>(this.baseUrl, request).pipe(tap(() => this.invalidateCache()));
  }

  update(id: number, request: BrandRequest): Observable<BrandResponse> {
    return this.http.put<BrandResponse>(`${this.baseUrl}/${id}`, request).pipe(tap(() => this.invalidateCache()));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`).pipe(tap(() => this.invalidateCache()));
  }
}
