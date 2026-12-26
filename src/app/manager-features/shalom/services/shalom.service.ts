import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ShalomScope,
  ShalomSessionStatus,
  ShalomShipmentDetailResponse,
  ShalomShipmentsResponse,
} from '../models/shalom.model';

export interface ShalomShipmentsFilter {
  fromDate?: string;
  toDate?: string;
  scope?: ShalomScope;
  page?: number;
  orderNumber?: string;
  documentNumber?: string;
  destination?: string;
}

@Injectable({
  providedIn: 'root',
})
export class ShalomService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/api/manager/shalom`;

  getSessionStatus(): Observable<ShalomSessionStatus> {
    return this.http.get<ShalomSessionStatus>(`${this.baseUrl}/session`);
  }

  saveSessionRaw(rawInput: string): Observable<ShalomSessionStatus> {
    return this.http.post<ShalomSessionStatus>(`${this.baseUrl}/session`, { rawInput });
  }

  clearSession(): Observable<{ cleared: boolean }> {
    return this.http.delete<{ cleared: boolean }>(`${this.baseUrl}/session`);
  }

  listShipments(filter: ShalomShipmentsFilter = {}): Observable<ShalomShipmentsResponse> {
    let params = new HttpParams();
    if (filter.fromDate) params = params.set('from_date', filter.fromDate);
    if (filter.toDate) params = params.set('to_date', filter.toDate);
    if (filter.scope) params = params.set('scope', filter.scope);
    if (filter.page) params = params.set('page', String(filter.page));
    if (filter.orderNumber?.trim()) params = params.set('order_number', filter.orderNumber.trim());
    if (filter.documentNumber?.trim()) {
      params = params.set('document_number', filter.documentNumber.trim());
    }
    if (filter.destination?.trim()) params = params.set('destination', filter.destination.trim());

    return this.http.get<ShalomShipmentsResponse>(`${this.baseUrl}/shipments`, { params });
  }

  listPendingShipments(page = 1): Observable<ShalomShipmentsResponse> {
    const params = new HttpParams().set('page', String(page));
    return this.http.get<ShalomShipmentsResponse>(`${this.baseUrl}/shipments/pending`, { params });
  }

  getShipmentDetail(identifier: string): Observable<ShalomShipmentDetailResponse> {
    return this.http.get<ShalomShipmentDetailResponse>(
      `${this.baseUrl}/shipments/${encodeURIComponent(identifier)}`,
    );
  }

  downloadTicketPdf(oseId: string | number): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.baseUrl}/shipments/${encodeURIComponent(String(oseId))}/ticket-pdf`, {
      observe: 'response',
      responseType: 'blob',
    });
  }
}
