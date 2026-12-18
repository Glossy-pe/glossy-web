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
    this.productService.getAllProducts(0, 60, undefined, 'newest', this.config.audience)
      .pipe(catchError(() => of(null)))
      .subscribe(page => {
        if (!page) return;
        const current = this.product();
        const rank = (candidate: ProductResponseFull): number => {
          if (candidate.categoryId === current.categoryId) return 0;
          if (current.brandId != null && candidate.brandId === current.brandId) return 1;
          return 2;
        };

        this.recommendations.set(
          page.content
            .filter(candidate => candidate.id !== current.id && candidate.active)
            .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
            .slice(0, 12),
        );
      });
  }

  scroll(direction: -1 | 1): void {
    const track = this.track?.nativeElement;
    if (!track) return;
    track.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: 'smooth' });
  }
}
