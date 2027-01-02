import { ChangeDetectionStrategy, Component, computed, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, filter, finalize, map, switchMap } from 'rxjs/operators';
import { CatalogPdfStatus, ProductService } from '../../services/product.service';
import { CatalogPdfJobService } from '../../services/catalog-pdf-job.service';
import { environment } from '../../../../../environments/environment';
import { ProductSummary } from '../../models/product-summary.model';
import { ProductRequest } from '../../models/product-request.model';
import { PageResponse } from '../../../../../shared/models/page-response.model';
import { ProductCard } from '../product-card/product-card';
import { CategoryResponse } from '../../../category/models/category-response.model';
import { CategoryService } from '../../../category/services/category.service';
import { BrandService } from '../../../brands/services/brand.service';
import { BrandResponse } from '../../../brands/models/brand.model';
import { ProductFacetService } from '../../../../public-features/products/services/product-facet.service';
import { ProductFacetGroup } from '../../../../public-features/products/models/product-facet.model';

interface PricePreset {
  label: string;
  min: number | null;
  max: number | null;
}

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [FormsModule, ProductCard, DatePipe, NgTemplateOutlet],
  templateUrl: './product-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductList implements OnInit, OnDestroy {
  readonly skeletonItems = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  readonly pricePresets: PricePreset[] = [
    { label: 'Hasta S/ 25', min: null, max: 25 },
    { label: 'S/ 25 a S/ 50', min: 25, max: 50 },
    { label: 'S/ 50 a S/ 100', min: 50, max: 100 },
    { label: 'Más de S/ 100', min: 100, max: null },
  ];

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
  activeFilter     = signal<boolean | null>(null);
  selectedBrandIds = signal<number[]>([]);
  minPrice         = signal<number | null>(null);
  maxPrice         = signal<number | null>(null);
  draftMinPrice    = signal<string>('');
  draftMaxPrice    = signal<string>('');
  selectedFacetIds = signal<number[]>([]);

  categories       = signal<CategoryResponse[]>([]);
  brands           = signal<BrandResponse[]>([]);
  facetGroups      = signal<ProductFacetGroup[]>([]);
  mobileFiltersOpen = signal(false);
  showAllBrands     = signal(false);
  collapsedSections = signal<Record<string, boolean>>({});

  visibleBrands = computed(() =>
    this.showAllBrands() ? this.brands() : this.brands().slice(0, 6),
  );

  activeCategoryName = computed(() => {
    const id = this.categoryId();
    if (id === null) return null;
    return this.categories().find(c => c.id === id)?.name ?? null;
  });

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

  activeFilterCount = computed(() =>
    this.selectedBrandIds().length
    + this.selectedFacetIds().length
    + (this.minPrice() != null || this.maxPrice() != null ? 1 : 0)
    + (this.missingBoxConfig() ? 1 : 0)
    + (this.templateFilter() ? 1 : 0)
    + (this.activeFilter() !== null ? 1 : 0)
    + (this.categoryId() !== null ? 1 : 0),
  );

  hasAnyFilter = computed(() =>
    this.activeFilterCount() > 0 || this.query().trim().length > 0,
  );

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

  // ── Modal Catálogo PDF ───────────────────────────────────────────
  readonly catalogEnv: 'prod' | 'local' = environment.production ? 'prod' : 'local';
  showCatalogModal          = signal(false);
  catalogLoading            = signal(false);
  catalogResetting          = signal(false);
  catalogUploadingIntroSlot = signal<1 | 2 | null>(null);
  catalogStatus             = signal<CatalogPdfStatus | null>(null);
  catalogError              = signal('');
  catalogFeedback           = signal('');
  copiedCatalogLink         = signal(false);
  selectedCatalogSlugs      = signal<Set<string>>(new Set());

  private catalogJobSub?: import('rxjs').Subscription;

  get catalogGenerating() {
    return this.catalogJob.isRunning;
  }

  constructor(
    private productService: ProductService,
    private categoryService: CategoryService,
    private brandService: BrandService,
    private facetService: ProductFacetService,
    private router: Router,
    readonly catalogJob: CatalogPdfJobService,
  ) {}

  ngOnInit(): void {
    this.categoryService.getAll().subscribe(cats => this.categories.set(cats));
    this.brandService.getAll().pipe(catchError(() => of([]))).subscribe(brands => this.brands.set(brands));
    this.facetService.getManagerGroups().pipe(catchError(() => of([]))).subscribe(groups => this.facetGroups.set(groups));

    this.catalogJobSub = this.catalogJob.finished$.subscribe((job) => {
      if (job.status === 'FAILED') {
        this.catalogError.set(job.error || 'No se pudo generar el catálogo PDF.');
      } else if (job.status === 'CANCELLED') {
        this.catalogFeedback.set('Generación cancelada por el usuario.');
        if (this.showCatalogModal()) {
          this.loadCatalogStatus();
        }
      } else {
        const updated = job.summary?.updated_categories?.length ?? job.completed_categories ?? 0;
        this.catalogFeedback.set(
          job.status === 'UP_TO_DATE'
            ? 'Todas las categorías ya estaban al día.'
            : `Actualizadas ${updated} ${updated === 1 ? 'categoría' : 'categorías'} y publicada la carpeta en Cloudflare R2.`,
        );
        if (this.showCatalogModal()) {
          this.loadCatalogStatus();
        }
      }
    });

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
          this.selectedBrandIds(),
          this.minPrice(),
          this.maxPrice(),
          this.selectedFacetIds(),
          this.activeFilter(),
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
    this.catalogJobSub?.unsubscribe();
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

  setActiveFilter(value: boolean | null): void {
    if (this.activeFilter() === value) return;
    this.activeFilter.set(value);
    this.request$.next({ page: 1 });
  }

  toggleBrand(brandId: number): void {
    this.selectedBrandIds.update(list =>
      list.includes(brandId) ? list.filter(id => id !== brandId) : [...list, brandId],
    );
    this.request$.next({ page: 1 });
  }

  toggleFacet(facetId: number): void {
    this.selectedFacetIds.update(list =>
      list.includes(facetId) ? list.filter(id => id !== facetId) : [...list, facetId],
    );
    this.request$.next({ page: 1 });
  }

  applyPriceRange(min: number | null, max: number | null): void {
    const same = this.minPrice() === min && this.maxPrice() === max;
    const nextMin = same ? null : min;
    const nextMax = same ? null : max;
    this.minPrice.set(nextMin);
    this.maxPrice.set(nextMax);
    this.draftMinPrice.set(nextMin != null ? String(nextMin) : '');
    this.draftMaxPrice.set(nextMax != null ? String(nextMax) : '');
    this.request$.next({ page: 1 });
  }

  applyDraftPrice(): void {
    const rawMin = String(this.draftMinPrice() ?? '').trim();
    const rawMax = String(this.draftMaxPrice() ?? '').trim();
    const parsedMin = rawMin === '' ? null : Number(rawMin);
    const parsedMax = rawMax === '' ? null : Number(rawMax);
    this.minPrice.set(parsedMin != null && !Number.isNaN(parsedMin) ? parsedMin : null);
    this.maxPrice.set(parsedMax != null && !Number.isNaN(parsedMax) ? parsedMax : null);
    this.request$.next({ page: 1 });
  }

  isPresetActive(preset: PricePreset): boolean {
    return this.minPrice() === preset.min && this.maxPrice() === preset.max;
  }

  toggleSection(key: string): void {
    this.collapsedSections.update(prev => ({ ...prev, [key]: !prev[key] }));
  }

  isSectionCollapsed(key: string): boolean {
    return !!this.collapsedSections()[key];
  }

  clearFilters(): void {
    this.query.set('');
    this.categoryId.set(null);
    this.missingBoxConfig.set(false);
    this.templateFilter.set('');
    this.activeFilter.set(null);
    this.selectedBrandIds.set([]);
    this.minPrice.set(null);
    this.maxPrice.set(null);
    this.draftMinPrice.set('');
    this.draftMaxPrice.set('');
    this.selectedFacetIds.set([]);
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

  // ── Catálogo PDF (Producción -> R2) ──────────────────────────────
  openCatalogModal(): void {
    this.showCatalogModal.set(true);
    this.catalogError.set('');
    this.catalogFeedback.set('');
    this.copiedCatalogLink.set(false);
    this.loadCatalogStatus();
  }

  closeCatalogModal(): void {
    this.showCatalogModal.set(false);
  }

  loadCatalogStatus(): void {
    this.catalogLoading.set(true);
    this.catalogError.set('');
    this.productService
      .getCatalogPdfStatus(this.catalogEnv)
      .pipe(finalize(() => this.catalogLoading.set(false)))
      .subscribe({
        next: (status) => {
          this.catalogStatus.set(status);
          const pendingSlugs = (status.categories ?? [])
            .filter(c => c.needs_update)
            .map(c => c.slug);
          this.selectedCatalogSlugs.set(new Set(pendingSlugs));
          this.catalogJob.syncFromStatus(this.catalogEnv, status.job);
        },
        error: (err) => {
          console.error(err);
          this.catalogError.set(err?.error?.message || 'No se pudo consultar el estado del catálogo.');
        },
      });
  }

  toggleCatalogSlug(slug: string): void {
    const next = new Set(this.selectedCatalogSlugs());
    if (next.has(slug)) {
      next.delete(slug);
    } else {
      next.add(slug);
    }
    this.selectedCatalogSlugs.set(next);
  }

  selectPendingCatalogSlugs(): void {
    const pending = (this.catalogStatus()?.categories ?? [])
      .filter(c => c.needs_update)
      .map(c => c.slug);
    this.selectedCatalogSlugs.set(new Set(pending));
  }

  selectAllCatalogSlugs(): void {
    const all = (this.catalogStatus()?.categories ?? []).map(c => c.slug);
    this.selectedCatalogSlugs.set(new Set(all));
  }

  clearCatalogSlugs(): void {
    this.selectedCatalogSlugs.set(new Set());
  }

  generateCatalogPdf(force = false, useSelection = false): void {
    if (this.catalogGenerating()) return;
    this.catalogError.set('');
    this.catalogFeedback.set('');
    const selected = useSelection ? Array.from(this.selectedCatalogSlugs()) : undefined;
    this.catalogJob.start(this.catalogEnv, force, selected);
  }

  onIntroPdfSelected(slot: 1 | 2, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      this.catalogError.set('Solo se permiten archivos PDF para reemplazar la hoja.');
      return;
    }

    this.catalogUploadingIntroSlot.set(slot);
    this.catalogError.set('');
    this.catalogFeedback.set('');
    this.productService
      .uploadCatalogIntroPdf(slot, file, this.catalogEnv)
      .pipe(finalize(() => this.catalogUploadingIntroSlot.set(null)))
      .subscribe({
        next: (res) => {
          this.catalogFeedback.set(
            res.message || `Hoja ${slot} actualizada. Selecciona las categorías que deseas regenerar.`,
          );
          this.loadCatalogStatus();
        },
        error: (err) => {
          console.error(err);
          this.catalogError.set(err?.error?.message || `No se pudo subir el PDF para la hoja ${slot}.`);
        },
      });
  }

  resetIntroPdf(slot: 1 | 2): void {
    if (this.catalogGenerating() || this.catalogUploadingIntroSlot() !== null) return;
    this.catalogUploadingIntroSlot.set(slot);
    this.catalogError.set('');
    this.catalogFeedback.set('');
    this.productService
      .resetCatalogIntroPdf(slot, this.catalogEnv)
      .pipe(finalize(() => this.catalogUploadingIntroSlot.set(null)))
      .subscribe({
        next: (res) => {
          this.catalogFeedback.set(res.message || `Hoja ${slot} restaurada al diseño por defecto.`);
          this.loadCatalogStatus();
        },
        error: (err) => {
          console.error(err);
          this.catalogError.set(err?.error?.message || `No se pudo restaurar la hoja ${slot}.`);
        },
      });
  }

  resetCatalogPdfs(): void {
    if (this.catalogGenerating() || this.catalogResetting()) return;
    const envLabel = this.catalogEnv === 'prod' ? 'PRODUCCIÓN (catalog/prod)' : 'DESARROLLO (catalog/dev)';
    const confirmed = window.confirm(
      `¿Eliminar todos los PDFs y el caché de ${envLabel} para empezar de 0?\n\nLos links actuales dejarán de mostrarse hasta volver a generar el catálogo.`,
    );
    if (!confirmed) return;

    this.catalogResetting.set(true);
    this.catalogError.set('');
    this.catalogFeedback.set('');
    this.productService
      .resetCatalogPdf(this.catalogEnv)
      .pipe(finalize(() => this.catalogResetting.set(false)))
      .subscribe({
        next: (res) => {
          this.catalogJob.clearJob();
          this.catalogFeedback.set(
            res.message || `Se eliminaron ${res.deleted_count} archivos. Listo para empezar de 0.`,
          );
          this.loadCatalogStatus();
        },
        error: (err) => {
          console.error(err);
          this.catalogError.set(err?.error?.message || 'No se pudieron eliminar los PDFs.');
        },
      });
  }

  copyCatalogUrl(): void {
    const url = this.catalogStatus()?.folder_url || this.catalogStatus()?.public_url;
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(url).then(() => {
      this.copiedCatalogLink.set(true);
      setTimeout(() => this.copiedCatalogLink.set(false), 2000);
    });
  }

  catalogViewUrl(customUrl?: string | null): string | null {
    const status = this.catalogStatus();
    const url = customUrl || status?.folder_url || status?.public_url;
    if (!url) return null;
    const stamp = status?.last_generated_at ? encodeURIComponent(status.last_generated_at) : Date.now();
    return `${url}?v=${stamp}`;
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
