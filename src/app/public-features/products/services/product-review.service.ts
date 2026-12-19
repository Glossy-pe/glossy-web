import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface ReviewMediaItem {
  id?: number;
  url: string;
  mediaType: 'IMAGE' | 'VIDEO';
}

export interface ProductReviewItem {
  id: number;
  productId: number;
  productName: string;
  authorName: string;
  authorAvatarUrl: string | null;
  rating: number;
  title: string | null;
  comment: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  moderatedAt: string | null;
  media: ReviewMediaItem[];
}

export interface ProductReviewSummary {
  averageRating: number;
  totalReviews: number;
  distribution: Record<string, number>;
  reviews: ProductReviewItem[];
}

export interface CreateReviewPayload {
  rating: number;
  title?: string;
  comment: string;
  authorName?: string;
  media: ReviewMediaItem[];
}

@Injectable({ providedIn: 'root' })
export class ProductReviewService {
  private readonly guestUrl = `${environment.apiUrl}/api/guest`;
  private readonly managerUrl = `${environment.apiUrl}/api/manager/reviews`;

  constructor(private readonly http: HttpClient) {}

  getProductReviews(productId: number, rating?: number | null, withMedia = false): Observable<ProductReviewSummary> {
    let params = new HttpParams();
    if (rating != null) params = params.set('rating', String(rating));
    if (withMedia) params = params.set('withMedia', 'true');
    return this.http.get<ProductReviewSummary>(`${this.guestUrl}/products/${productId}/reviews`, { params });
  }

  uploadReviewMedia(file: File, accessToken: string): Observable<ReviewMediaItem> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ReviewMediaItem>(`${this.guestUrl}/reviews/media`, formData, {
      headers: this.bearer(accessToken),
    });
  }

  createReview(productId: number, payload: CreateReviewPayload, accessToken: string): Observable<ProductReviewItem> {
    return this.http.post<ProductReviewItem>(`${this.guestUrl}/products/${productId}/reviews`, payload, {
      headers: this.bearer(accessToken),
    });
  }

  getAvatar(accessToken: string): Observable<{ avatarUrl: string }> {
    return this.http.get<{ avatarUrl: string }>(`${this.guestUrl}/profile/avatar`, {
      headers: this.bearer(accessToken),
    });
  }

  uploadAvatar(file: File, accessToken: string): Observable<{ avatarUrl: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ avatarUrl: string }>(`${this.guestUrl}/profile/avatar`, formData, {
      headers: this.bearer(accessToken),
    });
  }

  // Manager
  getManagerReviews(status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'): Observable<ProductReviewItem[]> {
    const params = new HttpParams().set('status', status);
    return this.http.get<ProductReviewItem[]>(this.managerUrl, { params });
  }

  moderateReview(id: number, status: 'APPROVED' | 'REJECTED' | 'PENDING'): Observable<ProductReviewItem> {
    return this.http.patch<ProductReviewItem>(`${this.managerUrl}/${id}/status`, { status });
  }

  deleteReview(id: number): Observable<void> {
    return this.http.delete<void>(`${this.managerUrl}/${id}`);
  }

  private bearer(token: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }
}
