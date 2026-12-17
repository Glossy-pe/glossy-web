import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResponse } from '../../../../shared/models/page-response.model';
import {
  CustomerDetailResponse,
  CustomerRequest,
  CustomerResponse,
} from '../models/customer.model';

@Injectable({
  providedIn: 'root',
})
export class CustomerService {
  private readonly baseUrl = `${environment.apiUrl}/api/manager/customers`;

  constructor(private http: HttpClient) {}

  getAll(page = 0, size = 12, q?: string): Observable<PageResponse<CustomerResponse>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (q?.trim()) {
      params = params.set('q', q.trim());
    }
    return this.http.get<PageResponse<CustomerResponse>>(this.baseUrl, { params });
  }

  search(q?: string, limit = 8): Observable<CustomerResponse[]> {
    let params = new HttpParams().set('limit', limit);
    if (q?.trim()) {
      params = params.set('q', q.trim());
    }
    return this.http.get<CustomerResponse[]>(`${this.baseUrl}/search`, { params });
  }

  getById(id: number): Observable<CustomerDetailResponse> {
    return this.http.get<CustomerDetailResponse>(`${this.baseUrl}/${id}`);
  }

  create(request: CustomerRequest): Observable<CustomerResponse> {
    return this.http.post<CustomerResponse>(this.baseUrl, request);
  }

  update(id: number, request: CustomerRequest): Observable<CustomerResponse> {
    return this.http.put<CustomerResponse>(`${this.baseUrl}/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
