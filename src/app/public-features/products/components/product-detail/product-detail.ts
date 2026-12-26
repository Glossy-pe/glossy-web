import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, Location } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, EMPTY, catchError, combineLatest, distinctUntilChanged, filter, map, switchMap, tap } from 'rxjs';
import { ProductService } from '../../services/product.service';
import { ProductResponseFull, SaleTemplate } from '../../models/product-response-full.model';
import { VariantResponseFull } from '../../../variants/models/variant-response.full.mode';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import { IMAGE_SIZES } from '../../../../../shared/utils/image-url';
import { DecimalPipe } from '@angular/common';
import { parseProductId, productSlug } from '../../../../../shared/utils/slug';
import { PRODUCT_VIEW_CONFIG } from '../../config/product-view.config';
import { ProductRecommendations } from '../product-recommendations/product-recommendations';
import { ProductReviewsComponent } from '../product-reviews/product-reviews';
import { CartService } from '../../../cart/services/cart.service';
import { AuthService } from '../../../../manager-features/authentication/services/auth.service';

interface GalleryImage {
  url: string;
  grayscale: boolean;
  type: 'image' | 'video';
}

const PLACEHOLDER_IMAGE: GalleryImage = {
  url: 'https://placehold.co/400x500/F3F4F6/9CA3AF?text=No+Image',
  grayscale: false,
  type: 'image',
};

@Component({
  selector: 'app-product-detail',
  imports: [CurrencyPipe, CfImagePipe, DecimalPipe, ProductRecommendations, ProductReviewsComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.scss',
})
export class ProductDetail {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);
  private productService = inject(ProductService);
  private cartService = inject(CartService);
  private authService = inject(AuthService);
  readonly config = inject(PRODUCT_VIEW_CONFIG);

  readonly isManager = computed(() => {
    this.authService.currentUser();
    return this.authService.isManagerSession();
  });

  readonly mediumWidth = IMAGE_SIZES.medium;
  readonly miniWidth = IMAGE_SIZES.mini;
  readonly largeWidth = IMAGE_SIZES.large; // nuevo: 1600

  product = signal<ProductResponseFull | null>(null);
  isLoading = signal(true);
  hasError = signal(false);
  mediaError = signal(false);

  selectedVariant = signal<VariantResponseFull | null>(null);
  selectedImageIndex = signal(0);
  quantity = signal(1);
  isLightboxOpen = signal(false);
  showToast = signal(false);
  imageLoading = signal(false);
  cartToastMessage = signal('Producto agregado al carrito');

  private lastShownUrl: string | null = null;
  private static readonly LOADING_SPINNER_DELAY_MS = 150;
  private loadingSpinnerTimeout: ReturnType<typeof setTimeout> | null = null;
  private toastTimeout: ReturnType<typeof setTimeout> | null = null;
  private retry$ = new BehaviorSubject<void>(undefined);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.toastTimeout) clearTimeout(this.toastTimeout);
      this.clearLoadingSpinnerTimeout();
    });

    // Un solo pipeline: reacciona al id de la URL y al botón "Reintentar".
    // switchMap cancela la petición anterior si el id cambia.
    combineLatest([
  this.route.paramMap.pipe(map(p => parseProductId(p.get('id'))), distinctUntilChanged()),
  this.retry$,
]).pipe(
      filter(([id]) => id > 0),
      tap(() => { this.isLoading.set(true); this.hasError.set(false); }),
      switchMap(([id]) =>
  this.productService.getByIdCached(id, this.config.audience).pipe(
          catchError(err => {
            console.error(err);
            this.hasError.set(true);
            this.isLoading.set(false);
            return EMPTY;
          }),
        ),
      ),
      takeUntilDestroyed(),
    ).subscribe(res => {
  this.product.set(res);
  this.initializeProduct(res);
  this.isLoading.set(false);
  this.ensureCanonicalUrl(res);
});
  }

  loadProduct(): void {
    this.retry$.next();
  }

private initializeProduct(product: ProductResponseFull): void {
  const variants = this.sortedVariants(); // product() ya está seteado antes de llamar aquí
  const params = this.route.snapshot.queryParamMap;
  const tonoFromUrl = params.get('tono');

  let variant: VariantResponseFull | undefined;
  if (tonoFromUrl) {
    variant = variants.find(v => v.toneName?.toLowerCase() === tonoFromUrl.toLowerCase());
  }
  variant ??= variants.find(v => v.stock > 0) ?? variants[0];

  this.selectedVariant.set(variant ?? null);
  this.quantity.set(1);

  // imagen: la de la URL si es válida, si no la de siempre
  const img = Number(params.get('img'));
  const hasValidImageParam = Number.isInteger(img) && img >= 1 && img <= this.galleryImages().length;
  const defaultIndex = tonoFromUrl ? this.firstSelectedVariantImageIndex() : 0;
  this.setActiveImageIndex(hasValidImageParam ? img - 1 : defaultIndex);

  // visor ampliado
  this.isLightboxOpen.set(params.get('ver') === '1');
}

  // ── Variantes ────────────────────────────────────────────────────
selectVariant(variant: VariantResponseFull): void {
  if (this.selectedVariant()?.id === variant.id) {
    this.setActiveImageIndex(this.firstImageIndexForVariant(variant));
    this.syncUrl();
    return;
  }
  this.selectedVariant.set(variant);
  this.setActiveImageIndex(this.firstImageIndexForVariant(variant));

  if (variant.stock > 0 && this.quantity() > variant.stock) {
    this.quantity.set(variant.stock);
  }
  this.syncUrl();
}


  isVariantSelected(variant: VariantResponseFull): boolean {
    return this.selectedVariant()?.id === variant.id;
  }

  sortedVariants = computed<VariantResponseFull[]>(() =>
    this.sortByPosition(this.product()?.variants ?? []).filter(v => v.active)
  );

  availableCount = computed(() => this.sortedVariants().filter(v => v.stock > 0).length);
  allSoldOut = computed(() => this.sortedVariants().length > 0 && this.availableCount() === 0);
  totalProductStock = computed(() => this.sortedVariants().reduce((sum, v) => sum + (v.stock ?? 0), 0));

  saleTemplates = computed(() => {
    const variants = this.product()?.variants ?? [];
    return [...(this.product()?.saleTemplates ?? [])]
      .filter(t => (t.items?.length ?? 0) > 0 && t.items.every(i => {
        const v = variants.find(item => item.id === i.variantId);
        return !!v && v.stock >= i.quantity;
      }))
      .sort((a, b) => a.totalUnits - b.totalUnits);
  });

  isSoldOut(variant: VariantResponseFull): boolean {
    return variant.stock <= 0;
  }

  selectFirstAvailable(): void {
    const first = this.sortedVariants().find(v => v.stock > 0);
    if (first) this.selectVariant(first);
  }

  private sortByPosition<T extends { position: number; mainImage?: boolean }>(items: T[]): T[] {
    return [...items].sort((a, b) => Number(!!b.mainImage) - Number(!!a.mainImage) || a.position - b.position);
  }

  private firstSelectedVariantImageIndex(): number {
    const variant = this.selectedVariant();
    return variant ? this.firstImageIndexForVariant(variant) : 0;
  }

  private firstImageIndexForVariant(variant: VariantResponseFull): number {
    const productImageCount = this.sortByPosition(this.product()?.images ?? []).filter(img => !!img.url).length;
    const variantImages = this.sortByPosition(variant.images ?? []).filter(img => !!img.url);
    return variantImages.length ? productImageCount : 0;
  }

  // ── Galería ──────────────────────────────────────────────────────
  galleryImages = computed<GalleryImage[]>(() => {
    const product = this.product();
    const variant = this.selectedVariant();
    const isOutOfStock = !variant || this.isSoldOut(variant);

    const productImages: GalleryImage[] = this.sortByPosition(product?.images ?? [])
      .filter(img => !!img.url)
      .map(img => ({
        url: img.url,
        // si la variante está agotada y no tiene fotos propias, las del producto se ven en gris
        grayscale: false,
        type: this.resolveType(img.resourceType),
      }));

    const variantImages: GalleryImage[] = this.sortByPosition(variant?.images ?? [])
      .filter(img => !!img.url)
      .map(img => ({
        url: img.url,
        grayscale: isOutOfStock,
        type: this.resolveType(img.resourceType),
      }));

    const combined = [...productImages, ...variantImages];
    return combined.length ? combined : [PLACEHOLDER_IMAGE];
  });

  private resolveType(resourceType?: string): 'image' | 'video' {
    return resourceType?.toLowerCase() === 'video' ? 'video' : 'image';
  }

  activeImage = computed<GalleryImage>(() => {
    if (this.mediaError()) return PLACEHOLDER_IMAGE;
    const images = this.galleryImages();
    return images[this.selectedImageIndex()] ?? images[0];
  });

selectImage(index: number): void {
  this.setActiveImageIndex(index);
  this.syncUrl();
}

  private setActiveImageIndex(index: number): void {
    this.clearLoadingSpinnerTimeout();
    this.mediaError.set(false);

    const images = this.galleryImages();
    const safeIndex = index >= 0 && index < images.length ? index : 0;
    this.selectedImageIndex.set(safeIndex);

    const target = images[safeIndex];
    const targetUrl = target?.url ?? null;

    if (targetUrl === this.lastShownUrl || target?.type === 'video') {
      this.lastShownUrl = targetUrl;
      this.imageLoading.set(false);
      return;
    }

    this.lastShownUrl = targetUrl;
    this.loadingSpinnerTimeout = setTimeout(() => {
      this.imageLoading.set(true);
      this.loadingSpinnerTimeout = null;
    }, ProductDetail.LOADING_SPINNER_DELAY_MS);
  }

  onMediaLoaded(): void {
    this.clearLoadingSpinnerTimeout();
    this.imageLoading.set(false);
  }

  onMediaError(): void {
    this.clearLoadingSpinnerTimeout();
    this.imageLoading.set(false);
    this.mediaError.set(true);
  }

  private clearLoadingSpinnerTimeout(): void {
    if (this.loadingSpinnerTimeout) {
      clearTimeout(this.loadingSpinnerTimeout);
      this.loadingSpinnerTimeout = null;
    }
  }

  // ── Lightbox ─────────────────────────────────────────────────────
openLightbox(): void { this.isLightboxOpen.set(true);  this.syncUrl(); }
closeLightbox(): void { this.isLightboxOpen.set(false); this.syncUrl(); }

nextImage(): void {
  const total = this.galleryImages().length;
  this.setActiveImageIndex((this.selectedImageIndex() + 1) % total);
  this.syncUrl();
}

prevImage(): void {
  const total = this.galleryImages().length;
  this.setActiveImageIndex((this.selectedImageIndex() - 1 + total) % total);
  this.syncUrl();
}

  @HostListener('document:keydown', ['$event'])
  handleKeydown(event: KeyboardEvent): void {
    if (!this.isLightboxOpen()) return;
    if (event.key === 'Escape') this.closeLightbox();
    if (event.key === 'ArrowRight') this.nextImage();
    if (event.key === 'ArrowLeft') this.prevImage();
  }

  // ── Cantidad / carrito ───────────────────────────────────────────
  currentStock = computed<number>(() => this.selectedVariant()?.stock ?? 0);

  canAddToCart(): boolean {
    return !!(this.selectedVariant() && this.currentStock() > 0);
  }

  decreaseQuantity(): void {
    if (this.quantity() > 1) this.quantity.update(q => q - 1);
  }

  increaseQuantity(): void {
    const max = this.currentStock() || 99;
    if (this.quantity() < max) this.quantity.update(q => q + 1);
  }

  addToCart(): void {
    const product = this.product();
    const variant = this.selectedVariant();
    if (!product || !variant || !this.canAddToCart()) return;
    const added = this.cartService.add(product, variant, this.quantity(), this.config.audience);
    this.showCartFeedback(added ? 'Producto agregado al carrito' : 'No hay más stock disponible');
    this.quantity.set(1);
  }

  addTemplateToCart(template: SaleTemplate): void {
    const product = this.product();
    if (!product) return;
    const units = this.cartService.addTemplate(product, template, this.config.audience);
    this.showCartFeedback(
      units > 0
        ? `Promo «${template.name}» agregada (${units} u. con descuento)`
        : 'Stock insuficiente para agregar esta promo',
    );
  }

  private showCartFeedback(message: string): void {
    this.cartToastMessage.set(message);
    this.showToast.set(true);
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => {
      this.showToast.set(false);
      this.toastTimeout = null;
    }, 2800);
  }

  dismissToast(): void {
    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
      this.toastTimeout = null;
    }
    this.showToast.set(false);
  }

  goBack(): void {
    this.location.back();
  }

  /** Si el link trae solo el id o un slug viejo, lo deja en su forma correcta. */
private ensureCanonicalUrl(p: ProductResponseFull): void {
  const canonical = productSlug(p);
  if (this.route.snapshot.paramMap.get('id') === canonical) return;
  this.router.navigate([this.config.productBasePath, canonical], {
    queryParamsHandling: 'preserve',
    replaceUrl: true,
  });
}

private syncUrl(): void {
  this.router.navigate([], {
    relativeTo: this.route,
    queryParams: {
      tono: this.selectedVariant()?.toneName ?? null,
      img: this.selectedImageIndex() + 1,
      ver: this.isLightboxOpen() ? 1 : null,   // null lo quita de la URL
    },
    queryParamsHandling: 'merge',
    replaceUrl: true,
  });
}
}
