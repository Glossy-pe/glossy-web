import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BrandDetailResponse, BrandRequest, BrandResponse } from '../models/brand.model';

@Injectable({
  providedIn: 'root',
})
export class BrandService {
  private readonly baseUrl = `${environment.apiUrl}/api/manager/brands`;

  constructor(private http: HttpClient) {}

  getAll(): Observable<BrandResponse[]> {
    return this.http.get<BrandResponse[]>(this.baseUrl);
  }

  getById(id: number): Observable<BrandDetailResponse> {
    return this.http.get<BrandDetailResponse>(`${this.baseUrl}/${id}`);
  }

  create(request: BrandRequest): Observable<BrandResponse> {
    return this.http.post<BrandResponse>(this.baseUrl, request);
  }

  update(id: number, request: BrandRequest): Observable<BrandResponse> {
    return this.http.put<BrandResponse>(`${this.baseUrl}/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
