import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ProductResponseFull } from '../../models/product-response-full.model';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import { IMAGE_SIZES } from '../../../../../shared/utils/image-url';
import { productSlug } from '../../../../../shared/utils/slug';
import { PRODUCT_VIEW_CONFIG } from '../../config/product-view.config';

const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i;

@Component({
  selector: 'app-product-card',
  imports: [RouterLink, CfImagePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-card.html',
  styleUrl: './product-card.scss',
})
export class ProductCard {
  readonly config = inject(PRODUCT_VIEW_CONFIG);
  readonly isWholesale = this.config.audience === 'wholesale';
  private readonly destroyRef = inject(DestroyRef);

  product = input.required<ProductResponseFull>();
  priority = input(false);

  readonly thumbWidth = IMAGE_SIZES.thumb;

  private readonly hoverIndex = signal<number | null>(null);
  private startTimeout: ReturnType<typeof setTimeout> | null = null;
  private carouselInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearTimers());
  }

  slug = computed(() => productSlug(this.product()));
  link = computed(() => [this.config.basePath, 'products', this.slug()]);

  /** Galería única de imágenes del producto + sus variantes (sin videos). */
  galleryUrls = computed<string[]>(() => {
    const p = this.product();
    const seen = new Set<string>();
    const urls: string[] = [];
    const push = (url?: string | null) => {
      if (!url || VIDEO_EXT.test(url) || seen.has(url)) return;
      seen.add(url);
      urls.push(url);
    };

    const productImages = [...(p.images ?? [])].sort((a, b) => Number(b.mainImage) - Number(a.mainImage));
    productImages.forEach(img => push(img.url));
    (p.variants ?? []).forEach(v => (v.images ?? []).forEach(img => push(img.url)));
    return urls;
  });

  /** Índice determinístico que rota cada día para refrescar visualmente el catálogo. */
  dailyStartIndex = computed(() => {
    const urls = this.galleryUrls();
    if (urls.length <= 1) return 0;
    const now = new Date();
    const dayKey = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const id = this.product().id || 1;
    let hash = Math.imul(dayKey ^ Math.imul(id, 2654435761), 2246822519);
    hash = (hash ^ (hash >>> 13)) >>> 0;
    return hash % urls.length;
  });

  activeIndex = computed(() => {
    const total = this.galleryUrls().length;
    if (total === 0) return 0;
    const idx = this.hoverIndex() ?? this.dailyStartIndex();
    return idx % total;
  });

  mainImageUrl = computed(() => this.galleryUrls()[this.activeIndex()] ?? null);

  startCarousel(): void {
    const total = this.galleryUrls().length;
    if (total <= 1) return;

    this.clearTimers();
    const advance = () => {
      this.hoverIndex.update(current => ((current ?? this.dailyStartIndex()) + 1) % total);
    };

    this.startTimeout = setTimeout(() => {
      advance();
      this.carouselInterval = setInterval(advance, 1150);
    }, 350);
  }

  stopCarousel(): void {
    this.clearTimers();
    this.hoverIndex.set(null);
  }

  private clearTimers(): void {
    if (this.startTimeout !== null) {
      clearTimeout(this.startTimeout);
      this.startTimeout = null;
    }
    if (this.carouselInterval !== null) {
      clearInterval(this.carouselInterval);
      this.carouselInterval = null;
    }
  }

  bestVariant = computed(() => {
    const variants = this.product().variants ?? [];
    return variants.reduce<typeof variants[number] | null>((best, variant) =>
      best === null || variant.price < best.price ? variant : best, null);
  });

  hasDiscount = computed(() => !this.isWholesale && (this.bestVariant()?.discountPercent ?? 0) > 0);
  regularPrice = computed(() => this.bestVariant()?.regularPrice ?? null);

  price = computed(() => {
    if (this.isWholesale) {
      const prices = (this.product().saleTemplates ?? []).map(t => t.unitPrice);
      return prices.length ? Math.min(...prices) : null;
    }
    return this.bestVariant()?.price ?? null;
  });
}
