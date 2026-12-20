import { Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { CategoryResponse } from '../models/category-response.model';

@Injectable({
  providedIn: 'root',
})
export class CategoryService {
  private readonly baseUrl = `${environment.apiUrl}/api/manager/categories`;
  private all$?: Observable<CategoryResponse[]>;

  constructor(private http: HttpClient) {}

  getAll(): Observable<CategoryResponse[]> {
    if (!this.all$) {
      this.all$ = this.http.get<CategoryResponse[]>(this.baseUrl).pipe(shareReplay(1));
    }
    return this.all$;
  }

  invalidateCache(): void {
    this.all$ = undefined;
  }
}
