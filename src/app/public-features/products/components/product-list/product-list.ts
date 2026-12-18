import { Component, signal, computed, OnInit, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, defer, distinctUntilChanged, EMPTY, filter, finalize, map, Observable, Subject, switchMap } from 'rxjs';

import { PageResponse } from '../../../../../shared/models/page-response.model';
import { ProductResponseFull } from '../../models/product-response-full.model';
import { ProductCard } from '../product-card/product-card';
import { ProductService } from '../../services/product.service';
import { CategoryResponse } from '../../../categories/models/category-response.model';
import { CategoryService } from '../../../categories/services/category.service';
import { PRODUCT_VIEW_CONFIG } from '../../config/product-view.config';

@Component({
  selector: 'app-product-list',
  imports: [CommonModule, FormsModule, ProductCard],
  templateUrl: './product-list.html',
  styleUrl: './product-list.scss',
})
export class ProductList implements OnInit {

  readonly config = inject(PRODUCT_VIEW_CONFIG);

  private productService = inject(ProductService);
  private categoryService = inject(CategoryService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  // Estado
  products = signal<ProductResponseFull[]>([]);
  visibleProducts = computed(() => {
    const brandId = this.brandId();
    return brandId === null ? this.products() : this.products().filter(product => product.brandId === brandId);
  });
  loading = signal(false);
  currentPage = signal(1);
  totalPages = signal(0);
  pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    const start = Math.max(1, Math.min(current - 2, total - 4));
    return Array.from({ length: Math.max(0, Math.min(5, total)) }, (_, index) => start + index);
  });
  error = signal(false);

  // Filtros
  query = signal('');
  categoryId = signal<number | null>(null);
  brandId = signal<number | null>(null);
  sort = signal('newest');
  categories = signal<CategoryResponse[]>([]);

  private request$ = new Subject<{ reset: boolean }>();
  private search$ = new Subject<string>();

  ngOnInit(): void {
    this.categoryService.getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(cats => this.categories.set(cats));

    // Único pipeline de carga para navegación, filtros y reintentos.
    this.request$.pipe(
      switchMap(({ reset }) => {
        if (reset) this.reset();
        // defer: loading=true se aplica DESPUÉS de cancelar el inner anterior,
        // si no, el finalize del anterior lo deja en false
        return defer(() => {
          this.loading.set(true);
          this.error.set(false);
          return this.fetch().pipe(
            catchError(() => { this.error.set(true); return EMPTY; }),
            finalize(() => this.loading.set(false)),
          );
        });
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(res => this.handleResponse(res));

    // La búsqueda reinicia la paginación a la primera página.
    this.search$.pipe(
      map(q => q.trim()),
      debounceTime(400),
      distinctUntilChanged(),
      filter(q => q.length === 0 || q.length >= 2), // no buscar con 1 letra
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.resetToFirstPage());

    // URL → filtros
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(qp => {
        this.categoryId.set(qp.get('categoryId') ? Number(qp.get('categoryId')) : null);
        this.brandId.set(qp.get('brandId') ? Number(qp.get('brandId')) : null);
        const routeSort = qp.get('sort');
        this.sort.set(this.config.showSort
          ? (routeSort === 'relevance' ? '' : routeSort ?? 'newest')
          : 'newest');
        const page = Number(qp.get('page') ?? 1);
        this.currentPage.set(Number.isInteger(page) && page > 0 ? page : 1);
        this.request$.next({ reset: true });
      });
  }

  // Handlers públicos
  onQueryChange(value: string): void {
    this.query.set(value);
    this.search$.next(value);
  }

  onSortChange(v: string): void {
    this.sort.set(v);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { sort: v || 'relevance', page: null },
      queryParamsHandling: 'merge',
    });
    if (this.currentPage() === 1) this.request$.next({ reset: true });
  }

  selectCategory(id: number | null): void {
    if (this.categoryId() === id) return;
    this.categoryId.set(id);
    this.resetToFirstPage();
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage()) return;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page === 1 ? null : page },
      queryParamsHandling: 'merge',
    });
  }

  retry(): void {
    this.request$.next({ reset: false });
  }

  // Privados
  private fetch(): Observable<PageResponse<ProductResponseFull>> {
    const q = this.query().trim();
    const categoryId = this.categoryId() ?? undefined;
    const { audience, pageSize } = this.config;

    if (q) {
      return this.productService.search(q, categoryId, undefined, audience).pipe(
        map(results => {
          const start = (this.currentPage() - 1) * pageSize;
          const content = results.slice(start, start + pageSize);
          const totalPages = Math.ceil(results.length / pageSize);
          return {
            content,
            page: this.currentPage() - 1,
            size: pageSize,
            totalElements: results.length,
            totalPages,
            first: this.currentPage() === 1,
            last: this.currentPage() >= totalPages,
          } as PageResponse<ProductResponseFull>;
        }),
      );
    }

    return this.productService.getAllProducts(
      this.currentPage() - 1, pageSize, categoryId, this.sort() || undefined, audience);
  }

  private handleResponse(res: PageResponse<ProductResponseFull>): void {
    this.products.set(res.content);
    this.currentPage.set(res.page + 1);
    this.totalPages.set(res.totalPages);
  }

  private reset(): void {
    this.products.set([]);
    this.totalPages.set(0);
    this.error.set(false);
  }

  private resetToFirstPage(): void {
    const alreadyOnFirstPage = this.currentPage() === 1;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: null },
      queryParamsHandling: 'merge',
    });
    if (alreadyOnFirstPage) this.request$.next({ reset: true });
  }
}
