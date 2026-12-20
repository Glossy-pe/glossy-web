import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { GuestAuthService } from '../../../account/services/guest-auth.service';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import {
  ProductReviewService,
  ProductReviewSummary,
  ReviewMediaItem,
} from '../../services/product-review.service';

@Component({
  selector: 'app-product-reviews',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CfImagePipe],
  templateUrl: './product-reviews.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductReviewsComponent {
  productId = input.required<number>();

  readonly auth = inject(GuestAuthService);
  private readonly reviewService = inject(ProductReviewService);

  readonly starScale = [5, 4, 3, 2, 1];
  summary = signal<ProductReviewSummary | null>(null);
  loading = signal(false);
  ratingFilter = signal<number | null>(null);
  withMediaOnly = signal(false);

  // Formulario nueva reseña
  showForm = signal(false);
  rating = signal(5);
  hoverRating = signal(0);
  title = signal('');
  comment = signal('');
  uploadedMedia = signal<ReviewMediaItem[]>([]);
  uploadingMedia = signal(false);
  submitting = signal(false);
  formError = signal('');
  formSuccess = signal('');

  // Lightbox para ver fotos/videos de reseñas
  lightboxMedia = signal<ReviewMediaItem | null>(null);

  constructor() {
    effect(() => {
      const id = this.productId();
      const rating = this.ratingFilter();
      const withMedia = this.withMediaOnly();
      if (id) this.loadReviews(id, rating, withMedia);
    });
  }

  loadReviews(productId: number, rating: number | null, withMedia: boolean): void {
    this.loading.set(true);
    this.reviewService.getProductReviews(productId, rating, withMedia)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: res => this.summary.set(res),
        error: () => this.summary.set(null),
      });
  }

  toggleStarFilter(star: number): void {
    this.ratingFilter.set(this.ratingFilter() === star ? null : star);
  }

  toggleMediaFilter(): void {
    this.withMediaOnly.update(v => !v);
  }

  distributionPercent(star: number): number {
    const s = this.summary();
    if (!s || s.totalReviews === 0) return 0;
    const count = s.distribution?.[String(star)] ?? 0;
    return Math.round((count / s.totalReviews) * 100);
  }

  distributionCount(star: number): number {
    return this.summary()?.distribution?.[String(star)] ?? 0;
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;

    const token = this.auth.currentUser()?.accessToken;
    if (!token) return;

    const remaining = 6 - this.uploadedMedia().length;
    const toUpload = files.slice(0, Math.max(0, remaining));
    if (!toUpload.length) {
      this.formError.set('Puedes subir hasta 6 fotos o videos por reseña.');
      return;
    }

    this.formError.set('');
    this.uploadingMedia.set(true);
    let pending = toUpload.length;
    for (const file of toUpload) {
      this.reviewService.uploadReviewMedia(file, token).subscribe({
        next: item => {
          this.uploadedMedia.update(list => [...list, item]);
          if (--pending === 0) this.uploadingMedia.set(false);
        },
        error: err => {
          this.formError.set(err?.error?.message ?? 'No se pudo subir uno de los archivos.');
          if (--pending === 0) this.uploadingMedia.set(false);
        },
      });
    }
  }

  removeUploadedMedia(index: number): void {
    this.uploadedMedia.update(list => list.filter((_, i) => i !== index));
  }

  submitReview(): void {
    const user = this.auth.currentUser();
    if (!user?.accessToken) return;
    if (!this.comment().trim()) {
      this.formError.set('Cuéntanos tu experiencia con el producto.');
      return;
    }
    this.formError.set('');
    this.formSuccess.set('');
    this.submitting.set(true);

    this.reviewService.createReview(this.productId(), {
      rating: this.rating(),
      title: this.title().trim() || undefined,
      comment: this.comment().trim(),
      authorName: user.name || user.username,
      media: this.uploadedMedia(),
    }, user.accessToken)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          this.title.set('');
          this.comment.set('');
          this.rating.set(5);
          this.uploadedMedia.set([]);
          this.showForm.set(false);
          this.formSuccess.set('¡Gracias por tu reseña! Quedará visible en la tienda apenas sea aprobada.');
        },
        error: err => this.formError.set(err?.error?.message ?? 'No se pudo enviar tu reseña.'),
      });
  }

  initials(name: string): string {
    return (name || 'U').trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('');
  }

  formatRelativeDate(dateStr: string): string {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return '';
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 60) return 'Hace un momento';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return diffMin === 1 ? 'Hace 1 minuto' : `Hace ${diffMin} minutos`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr === 1 ? 'Hace 1 hora' : `Hace ${diffHr} horas`;
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays < 7) return diffDays === 1 ? 'Hace 1 día' : `Hace ${diffDays} días`;
    return date.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  }
}
