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
import { BrandFilterOption, ProductFacetGroup, RatingFilterOption } from '../../models/product-facet.model';
import { ProductFacetService } from '../../services/product-facet.service';

export interface PricePreset {
  label: string;
  min: number | null;
  max: number | null;
}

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
  private facetService = inject(ProductFacetService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly pricePresets: PricePreset[] = [
    { label: 'Hasta S/ 25', min: null, max: 25 },
    { label: 'S/ 25 a S/ 50', min: 25, max: 50 },
    { label: 'S/ 50 a S/ 100', min: 50, max: 100 },
    { label: 'Más de S/ 100', min: 100, max: null },
  ];

  // Estado
  products = signal<ProductResponseFull[]>([]);
  visibleProducts = computed(() => this.products());
  loading = signal(false);
  currentPage = signal(1);
  totalPages = signal(0);
  totalElements = signal(0);
  pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    const start = Math.max(1, Math.min(current - 2, total - 4));
    return Array.from({ length: Math.max(0, Math.min(5, total)) }, (_, index) => start + index);
  });
  error = signal(false);

  // Filtros estilo Amazon
  query = signal('');
  categoryId = signal<number | null>(null);
  selectedBrandIds = signal<number[]>([]);
  minPrice = signal<number | null>(null);
  maxPrice = signal<number | null>(null);
  draftMinPrice = signal<string>('');
  draftMaxPrice = signal<string>('');
  minRating = signal<number | null>(null);
  sort = signal('recommended');
  categories = signal<CategoryResponse[]>([]);
  brands = signal<BrandFilterOption[]>([]);
  priceBounds = signal<{ min: number | null; max: number | null }>({ min: null, max: null });
  ratingOptions = signal<RatingFilterOption[]>([]);
  facetGroups = signal<ProductFacetGroup[]>([]);
  selectedFacetIds = signal<number[]>([]);
  mobileFiltersOpen = signal(false);
  showAllBrands = signal(false);
  collapsedSections = signal<Record<string, boolean>>({});

  visibleBrands = computed(() =>
    this.showAllBrands() ? this.brands() : this.brands().slice(0, 6),
  );

  selectedBrandChips = computed(() => {
    const selected = new Set(this.selectedBrandIds());
    return this.brands().filter(b => selected.has(b.id));
  });

  selectedFacetChips = computed(() => {
    const selected = new Set(this.selectedFacetIds());
    return this.facetGroups().flatMap(group =>
      group.values
        .filter(value => selected.has(value.id))
        .map(value => ({ id: value.id, groupName: group.name, name: value.name })),
    );
  });

  activeCategoryName = computed(() => {
    const id = this.categoryId();
    if (id === null) return null;
    return this.categories().find(c => c.id === id)?.name ?? null;
  });

  activeFilterCount = computed(() =>
    this.selectedFacetIds().length
    + this.selectedBrandIds().length
    + (this.minPrice() != null || this.maxPrice() != null ? 1 : 0)
    + (this.minRating() != null ? 1 : 0),
  );

  hasAnyFilter = computed(() =>
    this.activeFilterCount() > 0 || this.categoryId() !== null || this.query().trim().length > 0,
  );

  private request$ = new Subject<{ reset: boolean }>();
  private search$ = new Subject<string>();
  private filtersLoad$ = new Subject<number | null>();

  ngOnInit(): void {
    this.categoryService.getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(cats => this.categories.set(cats));

    this.filtersLoad$.pipe(
      distinctUntilChanged(),
      switchMap(catId =>
        this.facetService.getCatalogFilters(catId ?? undefined).pipe(
          catchError(() => EMPTY),
        ),
      ),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(res => {
      this.brands.set(res.brands ?? []);
      this.priceBounds.set(res.priceRange ?? { min: null, max: null });
      this.facetGroups.set(res.facetGroups ?? []);
      this.ratingOptions.set(res.ratings ?? []);
    });

    this.request$.pipe(
      switchMap(({ reset }) => {
        if (reset) this.reset();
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

    this.search$.pipe(
      map(q => q.trim()),
      debounceTime(400),
      distinctUntilChanged(),
      filter(q => q.length === 0 || q.length >= 2),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.resetToFirstPage());

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(qp => {
        const nextCategoryId = qp.get('categoryId') ? Number(qp.get('categoryId')) : null;
        this.categoryId.set(nextCategoryId);
        this.filtersLoad$.next(nextCategoryId);

        const rawBrands = [
          ...qp.getAll('brandIds').flatMap(v => v.split(',')),
          ...(qp.get('brandId') ? [qp.get('brandId')!] : []),
        ].map(Number).filter(id => Number.isInteger(id) && id > 0);
        this.selectedBrandIds.set([...new Set(rawBrands)]);

        const minP = qp.get('minPrice') !== null && qp.get('minPrice') !== '' ? Number(qp.get('minPrice')) : null;
        const maxP = qp.get('maxPrice') !== null && qp.get('maxPrice') !== '' ? Number(qp.get('maxPrice')) : null;
        this.minPrice.set(minP !== null && Number.isFinite(minP) && minP >= 0 ? minP : null);
        this.maxPrice.set(maxP !== null && Number.isFinite(maxP) && maxP >= 0 ? maxP : null);
        this.draftMinPrice.set(this.minPrice() != null ? String(this.minPrice()) : '');
        this.draftMaxPrice.set(this.maxPrice() != null ? String(this.maxPrice()) : '');

        const minR = qp.get('minRating') ? Number(qp.get('minRating')) : null;
        this.minRating.set(minR && minR >= 1 && minR <= 5 ? minR : null);

        const facetIds = qp.getAll('facetIds').flatMap(value => value.split(',')).map(Number)
          .filter(id => Number.isInteger(id) && id > 0);
        this.selectedFacetIds.set([...new Set(facetIds)]);

        const routeSort = qp.get('sort');
        this.sort.set(this.config.showSort
          ? (routeSort === 'relevance' ? 'recommended' : routeSort ?? 'recommended')
          : 'recommended');
        const page = Number(qp.get('page') ?? 1);
        this.currentPage.set(Number.isInteger(page) && page > 0 ? page : 1);
        this.request$.next({ reset: true });
      });
  }

  toggleSection(key: string): void {
    this.collapsedSections.update(map => ({ ...map, [key]: !map[key] }));
  }

  isSectionCollapsed(key: string): boolean {
    return !!this.collapsedSections()[key];
  }

  onQueryChange(value: string): void {
    this.query.set(value);
    this.search$.next(value);
  }

  onSortChange(v: string): void {
    this.sort.set(v);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { sort: v === 'recommended' ? null : v, page: null },
      queryParamsHandling: 'merge',
    });
  }

  selectCategory(id: number | null): void {
    if (this.categoryId() === id) return;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { categoryId: id, facetIds: null, page: null },
      queryParamsHandling: 'merge',
    });
  }

  toggleBrand(id: number): void {
    const next = this.selectedBrandIds().includes(id)
      ? this.selectedBrandIds().filter(v => v !== id)
      : [...this.selectedBrandIds(), id];
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { brandIds: next.length ? next.join(',') : null, brandId: null, page: null },
      queryParamsHandling: 'merge',
    });
  }

  applyPriceRange(min: number | null, max: number | null): void {
    const cleanMin = min != null && Number.isFinite(min) && min >= 0 ? min : null;
    const cleanMax = max != null && Number.isFinite(max) && max >= 0 ? max : null;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { minPrice: cleanMin, maxPrice: cleanMax, page: null },
      queryParamsHandling: 'merge',
    });
  }

  applyDraftPrice(): void {
    const min = this.draftMinPrice().trim() === '' ? null : Number(this.draftMinPrice());
    const max = this.draftMaxPrice().trim() === '' ? null : Number(this.draftMaxPrice());
    this.applyPriceRange(min, max);
  }

  isPresetActive(preset: PricePreset): boolean {
    return this.minPrice() === preset.min && this.maxPrice() === preset.max;
  }

  selectMinRating(stars: number | null): void {
    const next = this.minRating() === stars ? null : stars;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { minRating: next, page: null },
      queryParamsHandling: 'merge',
    });
  }

  toggleFacet(id: number): void {
    const next = this.selectedFacetIds().includes(id)
      ? this.selectedFacetIds().filter(value => value !== id)
      : [...this.selectedFacetIds(), id];
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { facetIds: next.length ? next.join(',') : null, page: null },
      queryParamsHandling: 'merge',
    });
  }

  clearFilters(): void {
    this.query.set('');
    this.mobileFiltersOpen.set(false);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        facetIds: null,
        categoryId: null,
        brandId: null,
        brandIds: null,
        minPrice: null,
        maxPrice: null,
        minRating: null,
        page: null,
      },
      queryParamsHandling: 'merge',
    });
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

  private fetch(): Observable<PageResponse<ProductResponseFull>> {
    const q = this.query().trim();
    const categoryId = this.categoryId() ?? undefined;
    const { audience, pageSize } = this.config;
    const extraFilters = {
      brandIds: this.selectedBrandIds(),
      minPrice: this.minPrice(),
      maxPrice: this.maxPrice(),
      minRating: this.minRating(),
    };

    if (q) {
      return this.productService.search(q, categoryId, undefined, audience, this.selectedFacetIds(), extraFilters).pipe(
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
      this.currentPage() - 1,
      pageSize,
      categoryId,
      this.sort() || undefined,
      audience,
      this.selectedFacetIds(),
      extraFilters,
    );
  }

  private handleResponse(res: PageResponse<ProductResponseFull>): void {
    this.products.set(res.content);
    this.currentPage.set(res.page + 1);
    this.totalPages.set(res.totalPages);
    this.totalElements.set(res.totalElements);
  }

  private reset(): void {
    this.products.set([]);
    this.totalPages.set(0);
    this.totalElements.set(0);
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
