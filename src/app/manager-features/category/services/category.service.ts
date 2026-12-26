import { Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay, tap } from 'rxjs';
import { CategoryResponse } from '../models/category-response.model';

@Injectable({
  providedIn: 'root',
})
export class CategoryService {
  private readonly baseUrl = `${environment.apiUrl}/api/manager/categories`;
  private all$?: Observable<CategoryResponse[]>;

  constructor(private http: HttpClient) {}

  getAll(force = false): Observable<CategoryResponse[]> {
    if (force || !this.all$) {
      this.all$ = this.http.get<CategoryResponse[]>(this.baseUrl).pipe(shareReplay(1));
    }
    return this.all$;
  }

  create(name: string, image?: string | null): Observable<CategoryResponse> {
    return this.http
      .post<CategoryResponse>(this.baseUrl, { name, image: image ?? null })
      .pipe(tap(() => this.invalidateCache()));
  }

  update(id: number, name: string, image?: string | null): Observable<CategoryResponse> {
    return this.http
      .put<CategoryResponse>(`${this.baseUrl}/${id}`, { name, image })
      .pipe(tap(() => this.invalidateCache()));
  }

  uploadImage(id: number, file: File): Observable<CategoryResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http
      .post<CategoryResponse>(`${this.baseUrl}/${id}/image`, formData)
      .pipe(tap(() => this.invalidateCache()));
  }

  removeImage(id: number): Observable<CategoryResponse> {
    return this.http
      .delete<CategoryResponse>(`${this.baseUrl}/${id}/image`)
      .pipe(tap(() => this.invalidateCache()));
  }

  invalidateCache(): void {
    this.all$ = undefined;
  }
}
