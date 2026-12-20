import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import {
  ProductReviewItem,
  ProductReviewService,
  ReviewMediaItem,
} from '../../../../public-features/products/services/product-review.service';

type ReviewTab = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

@Component({
  selector: 'app-review-moderation',
  standalone: true,
  imports: [CommonModule, RouterLink, CfImagePipe],
  templateUrl: './review-moderation.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewModerationComponent implements OnInit {
  private readonly reviewService = inject(ProductReviewService);

  readonly tabs: { key: ReviewTab; label: string }[] = [
    { key: 'PENDING', label: 'Pendientes' },
    { key: 'APPROVED', label: 'Aprobadas' },
    { key: 'REJECTED', label: 'Rechazadas' },
    { key: 'ALL', label: 'Todas' },
  ];

  activeTab = signal<ReviewTab>('PENDING');
  reviews = signal<ProductReviewItem[]>([]);
  loading = signal(false);
  busyId = signal<number | null>(null);
  notice = signal('');
  lightboxMedia = signal<ReviewMediaItem | null>(null);

  ngOnInit(): void {
    this.load();
  }

  selectTab(tab: ReviewTab): void {
    this.activeTab.set(tab);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.reviewService.getManagerReviews(this.activeTab())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: list => this.reviews.set(list),
        error: () => this.reviews.set([]),
      });
  }

  moderate(review: ProductReviewItem, status: 'APPROVED' | 'REJECTED'): void {
    this.busyId.set(review.id);
    this.notice.set('');
    this.reviewService.moderateReview(review.id, status)
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: () => {
          this.notice.set(status === 'APPROVED' ? 'Reseña aprobada y visible en tienda.' : 'Reseña rechazada.');
          this.load();
        },
        error: () => this.notice.set('No se pudo actualizar el estado de la reseña.'),
      });
  }

  remove(review: ProductReviewItem): void {
    if (!confirm(`¿Eliminar permanentemente la reseña de ${review.authorName}?`)) return;
    this.busyId.set(review.id);
    this.notice.set('');
    this.reviewService.deleteReview(review.id)
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: () => {
          this.notice.set('Reseña eliminada.');
          this.load();
        },
        error: () => this.notice.set('No se pudo eliminar la reseña.'),
      });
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
    return date.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}
