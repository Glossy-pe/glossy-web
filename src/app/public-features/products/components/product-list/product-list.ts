import { Component, signal, OnInit, OnDestroy, ElementRef, ViewChild, AfterViewInit, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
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
export class ProductList implements OnInit, AfterViewInit, OnDestroy {

  readonly config = inject(PRODUCT_VIEW_CONFIG);

  private productService = inject(ProductService);
  private categoryService = inject(CategoryService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  @ViewChild('sentinel') set sentinel(el: ElementRef | undefined) {
    if (el) this.observer?.observe(el.nativeElement);
  }

  // Estado
  products = signal<ProductResponseFull[]>([]);
  loading = signal(false);
  hasMore = signal(true);
  error = signal(false);

  // Filtros
  query = signal('');
  categoryId = signal<number | null>(null);
  sort = signal('newest');
  categories = signal<CategoryResponse[]>([]);

  private page = 0;
  private observer?: IntersectionObserver;
  private request$ = new Subject<{ reset: boolean }>();
  private search$ = new Subject<string>();

  ngOnInit(): void {
    this.categoryService.getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(cats => this.categories.set(cats));

    // Único pipeline de carga (reset, scroll, retry, filtros)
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

    // Búsqueda con debounce → solo dispara request$
    this.search$.pipe(
      map(q => q.trim()),
      debounceTime(400),
      distinctUntilChanged(),
      filter(q => q.length === 0 || q.length >= 2), // no buscar con 1 letra
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.request$.next({ reset: true }));

    // URL → filtros
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(qp => {
        this.categoryId.set(qp.get('categoryId') ? Number(qp.get('categoryId')) : null);
        this.sort.set(this.config.showSort ? (qp.get('sort') ?? 'newest') : 'newest');
        this.request$.next({ reset: true });
      });
  }

  ngAfterViewInit(): void {
    this.observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && !this.loading() && this.hasMore()) {
        this.request$.next({ reset: false });
      }
    }, { rootMargin: '300px' });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.search$.complete();
    this.request$.complete();
  }

  // Handlers públicos
  onQueryChange(value: string): void {
    this.query.set(value);
    this.search$.next(value);
  }

  onSortChange(v: string): void {
    this.sort.set(v);
    this.request$.next({ reset: true });
  }

  selectCategory(id: number | null): void {
    if (this.categoryId() === id) return;
    this.categoryId.set(id);
    this.request$.next({ reset: true });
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
        map(results => ({
          content: results, page: 0, size: results.length,
          totalElements: results.length, totalPages: 1, first: true, last: true,
        } as PageResponse<ProductResponseFull>)),
      );
    }

    return this.productService.getAllProducts(
      this.page, pageSize, categoryId, this.sort() || undefined, audience);
  }

  private handleResponse(res: PageResponse<ProductResponseFull>): void {
    this.products.update(prev => [...prev, ...res.content]);
    this.hasMore.set(!res.last);
    this.page = res.page + 1;
  }

  private reset(): void {
    this.products.set([]);
    this.page = 0;
    this.hasMore.set(true);
    this.error.set(false);
  }
}