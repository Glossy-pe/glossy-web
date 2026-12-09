import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment'; // ajusta la ruta
import { PresenceHistoryPoint, PresenceLive, PresenceTopPage } from '../models/presence.model';

@Injectable({ providedIn: 'root' })
export class PresenceService {
  private http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/api/manager/presence`;

  live(): Observable<PresenceLive> {
    return this.http.get<PresenceLive>(`${this.baseUrl}/live`);
  }

  history(from: string, to: string, unit: string): Observable<PresenceHistoryPoint[]> {
    const params = new HttpParams().set('from', from).set('to', to).set('unit', unit);
    return this.http.get<PresenceHistoryPoint[]>(`${this.baseUrl}/history`, { params });
  }

  topPages(from: string, to: string, limit = 10): Observable<PresenceTopPage[]> {
    const params = new HttpParams().set('from', from).set('to', to).set('limit', limit);
    return this.http.get<PresenceTopPage[]>(`${this.baseUrl}/top-pages`, { params });
  }
}