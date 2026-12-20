import { ChangeDetectionStrategy, Component, computed, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, filter, finalize, map, switchMap } from 'rxjs/operators';
import { ProductService } from '../../services/product.service';
import { ProductSummary } from '../../models/product-summary.model';
import { ProductRequest } from '../../models/product-request.model';
import { PageResponse } from '../../../../../shared/models/page-response.model';
import { ProductCard } from '../product-card/product-card';
import { CategoryResponse } from '../../../category/models/category-response.model';
import { CategoryService } from '../../../category/services/category.service';

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [FormsModule, ProductCard],
  templateUrl: './product-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductList implements OnInit, OnDestroy {
  readonly skeletonItems = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  // Estado paginado
  products      = signal<ProductSummary[]>([]);
  loading       = signal(false);
  error         = signal(false);
  currentPage   = signal(1);
  totalPages    = signal(0);
  totalElements = signal(0);
  pageSize      = signal(12);

  // Filtros
  query            = signal('');
  categoryId       = signal<number | null>(null);
  sort             = signal('newest');
  missingBoxConfig = signal(false);
  templateFilter   = signal<'' | 'with' | 'without'>('');
  categories       = signal<CategoryResponse[]>([]);

  pageNumbers = computed<(number | 'ellipsis')[]>(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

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
  private request$ = new Subject<{ page: number; scrollTop?: boolean }>();

  // ── Modal creación ───────────────────────────────────────────────
  showModal   = signal(false);
  isCreating  = signal(false);
  createError = signal('');
  createForm  = signal<ProductRequest>({
    name: '', description: '', fullDescription: '',
    label: '', active: true, categoryId: 0,
  });

  constructor(
    private productService: ProductService,
    private categoryService: CategoryService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.categoryService.getAll().subscribe(cats => this.categories.set(cats));

    this.request$.pipe(
      switchMap(({ page, scrollTop }) => {
        this.loading.set(true);
        this.error.set(false);
        const safePage = Math.max(1, page);
        const q = this.query().trim();

        return this.productService.getSummaries(
          safePage - 1,
          this.pageSize(),
          this.categoryId() ?? undefined,
          q.length >= 2 ? q : undefined,
          this.sort() || undefined,
          this.missingBoxConfig() || undefined,
          this.templateFilter() || undefined,
        ).pipe(
          map(res => ({ res, ok: true, scrollTop: !!scrollTop })),
          catchError(() => of({ res: null as PageResponse<ProductSummary> | null, ok: false, scrollTop: false })),
          finalize(() => this.loading.set(false)),
        );
      }),
    ).subscribe(({ res, ok, scrollTop }) => {
      if (ok && res) {
        this.products.set(res.content);
        this.currentPage.set(res.page + 1);
        this.totalPages.set(res.totalPages);
        this.totalElements.set(res.totalElements);
        if (scrollTop && typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } else {
        this.error.set(true);
      }
    });

    this.search$.pipe(
      debounceTime(350),
      map(q => q.trim()),
      filter(q => q.length === 0 || q.length >= 2),
      distinctUntilChanged(),
    ).subscribe(() => this.request$.next({ page: 1 }));

    this.request$.next({ page: 1 });
  }

  ngOnDestroy(): void {
    this.search$.complete();
    this.request$.complete();
  }

  // ── Handlers públicos ────────────────────────────────────────────
  onQueryChange(value: string): void {
    this.query.set(value);
    this.search$.next(value);
  }

  onSortChange(value: string): void {
    this.sort.set(value);
    this.request$.next({ page: 1 });
  }

  onPageSizeChange(size: number): void {
    const nextSize = Number(size) || 12;
    if (this.pageSize() === nextSize) return;
    this.pageSize.set(nextSize);
    this.request$.next({ page: 1 });
  }

  selectCategory(id: number | null): void {
    if (this.categoryId() === id) return;
    this.categoryId.set(id);
    this.request$.next({ page: 1 });
  }

  toggleMissingBoxConfig(): void {
    this.missingBoxConfig.update((v) => !v);
    this.request$.next({ page: 1 });
  }

  toggleTemplateFilter(mode: 'with' | 'without'): void {
    this.templateFilter.update((current) => (current === mode ? '' : mode));
    this.request$.next({ page: 1 });
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage() || this.loading()) {
      return;
    }
    this.request$.next({ page, scrollTop: true });
  }

  retry(): void {
    this.request$.next({ page: this.currentPage() });
  }

  goToDetail(id: number): void {
    this.router.navigate(['/manager/products', id]);
  }

  // ── Modal ────────────────────────────────────────────────────────
  openModal(): void {
    this.createForm.set({
      name: 'DEFAULT', description: 'DEFAULT', fullDescription: 'DEFAULT',
      label: 'NA', active: true, categoryId: 1,
    });
    this.createError.set('');
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
  }

  saveProduct(): void {
    this.isCreating.set(true);
    this.createError.set('');
    this.productService.create(this.createForm())
      .pipe(finalize(() => this.isCreating.set(false)))
      .subscribe({
        next: res => { this.closeModal(); this.goToDetail(res.id); },
        error: err => {
          console.error(err);
          this.createError.set('No se pudo crear el producto. Intenta nuevamente.');
        },
      });
  }

  patchForm(patch: Partial<ProductRequest>): void {
    this.createForm.update(v => ({ ...v, ...patch }));
  }

  onProductDeleted(id: number): void {
    const remaining = this.products().filter(p => p.id !== id);
    this.products.set(remaining);
    this.totalElements.update(n => Math.max(0, n - 1));

    if (remaining.length === 0 && this.currentPage() > 1) {
      this.request$.next({ page: this.currentPage() - 1, scrollTop: true });
    } else if (remaining.length === 0 && this.totalPages() > 1) {
      this.request$.next({ page: 1 });
    }
  }
}
