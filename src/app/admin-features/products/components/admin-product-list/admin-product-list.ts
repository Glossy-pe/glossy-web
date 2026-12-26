import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, switchMap } from 'rxjs/operators';
import { AdminProductService, AdminProductStatusFilter } from '../../services/admin-product.service';
import { AdminProductSummary } from '../../models/admin-product.model';
import { PageResponse } from '../../../../../shared/models/page-response.model';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';

@Component({
  selector: 'app-admin-product-list',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, DatePipe, RouterLink, CfImagePipe],
  templateUrl: './admin-product-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminProductList implements OnInit, OnDestroy {
  products = signal<AdminProductSummary[]>([]);
  loading = signal(false);
  error = signal(false);

  status = signal<AdminProductStatusFilter>('deleted');
  query = signal('');

  currentPage = signal(1);
  totalPages = signal(0);
  totalElements = signal(0);
  readonly pageSize = 12;

  restoringId = signal<number | null>(null);
  feedbackMessage = signal('');
  feedbackError = signal('');

  pageNumbers = computed<(number | 'ellipsis')[]>(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages: (number | 'ellipsis')[] = [1];
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    if (start > 2) pages.push('ellipsis');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < total - 1) pages.push('ellipsis');
    pages.push(total);
    return pages;
  });

  private search$ = new Subject<string>();
  private request$ = new Subject<number>();

  constructor(private adminProductService: AdminProductService) {}

  ngOnInit(): void {
    this.request$
      .pipe(
        switchMap((page) => {
          this.loading.set(true);
          this.error.set(false);
          const safePage = Math.max(1, page);
          return this.adminProductService
            .getProducts(safePage - 1, this.pageSize, this.status(), this.query().trim() || undefined)
            .pipe(
              map((res) => ({ res, ok: true })),
              catchError(() => of({ res: null as PageResponse<AdminProductSummary> | null, ok: false })),
              finalize(() => this.loading.set(false))
            );
        })
      )
      .subscribe(({ res, ok }) => {
        if (ok && res) {
          this.products.set(res.content);
          this.currentPage.set(res.page + 1);
          this.totalPages.set(res.totalPages);
          this.totalElements.set(res.totalElements);
        } else {
          this.error.set(true);
        }
      });

    this.search$
      .pipe(debounceTime(300), map((q) => q.trim()), distinctUntilChanged())
      .subscribe(() => this.request$.next(1));

    this.request$.next(1);
  }

  ngOnDestroy(): void {
    this.search$.complete();
    this.request$.complete();
  }

  setStatus(next: AdminProductStatusFilter): void {
    if (this.status() === next) return;
    this.status.set(next);
    this.feedbackMessage.set('');
    this.feedbackError.set('');
    this.request$.next(1);
  }

  onSearchInput(value: string): void {
    this.query.set(value);
    this.search$.next(value);
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage()) return;
    this.request$.next(page);
  }

  reload(): void {
    this.request$.next(this.currentPage());
  }

  restoreProduct(product: AdminProductSummary): void {
    if (this.restoringId() !== null) return;
    this.restoringId.set(product.id);
    this.feedbackMessage.set('');
    this.feedbackError.set('');

    this.adminProductService
      .restore(product.id)
      .pipe(finalize(() => this.restoringId.set(null)))
      .subscribe({
        next: () => {
          this.feedbackMessage.set(`Producto "${product.name}" restaurado correctamente.`);
          if (this.status() === 'deleted') {
            this.products.update((list) => list.filter((p) => p.id !== product.id));
            this.totalElements.update((n) => Math.max(0, n - 1));
          } else {
            this.products.update((list) =>
              list.map((p) => (p.id === product.id ? { ...p, deleted: false, deletedAt: null, active: true } : p))
            );
          }
        },
        error: (err) => {
          console.error(err);
          this.feedbackError.set(err?.error?.message || 'No se pudo restaurar el producto.');
        },
      });
  }
}
