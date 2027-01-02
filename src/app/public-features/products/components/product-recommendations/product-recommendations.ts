import { Component, ElementRef, inject, input, OnInit, signal, ViewChild } from '@angular/core';
import { catchError, of } from 'rxjs';
import { ProductResponseFull } from '../../models/product-response-full.model';
import { ProductService } from '../../services/product.service';
import { PRODUCT_VIEW_CONFIG } from '../../config/product-view.config';
import { ProductCard } from '../product-card/product-card';

@Component({
  selector: 'app-product-recommendations',
  imports: [ProductCard],
  templateUrl: './product-recommendations.html',
})
export class ProductRecommendations implements OnInit {
  readonly product = input.required<ProductResponseFull>();

  private readonly productService = inject(ProductService);
  private readonly config = inject(PRODUCT_VIEW_CONFIG);

  @ViewChild('track') private track?: ElementRef<HTMLDivElement>;

  recommendations = signal<ProductResponseFull[]>([]);

  ngOnInit(): void {
    this.productService.getAllProducts(0, 60, undefined, 'recommended', this.config.audience)
      .pipe(catchError(() => of(null)))
      .subscribe(page => {
        if (!page) return;
        const current = this.product();
        const daySeed = this.todayKey();
        const rank = (candidate: ProductResponseFull): number => {
          if (candidate.categoryId === current.categoryId) return 0;
          if (current.brandId != null && candidate.brandId === current.brandId) return 1;
          return 2;
        };

        this.recommendations.set(
          page.content
            .filter(candidate => candidate.id !== current.id && candidate.active)
            .sort((a, b) =>
              rank(a) - rank(b)
              || this.dailyHash(`${daySeed}:${current.id}:${b.id}`) - this.dailyHash(`${daySeed}:${current.id}:${a.id}`),
            )
            .slice(0, 12),
        );
      });
  }

  private todayKey(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private dailyHash(input: string): number {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  }

  scroll(direction: -1 | 1): void {
    const track = this.track?.nativeElement;
    if (!track) return;
    track.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: 'smooth' });
  }
}
