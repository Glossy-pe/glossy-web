import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ProductResponseFull } from '../../models/product-response-full.model';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import { IMAGE_SIZES } from '../../../../../shared/utils/image-url';
import { productSlug } from '../../../../../shared/utils/slug';
import { PRODUCT_VIEW_CONFIG } from '../../config/product-view.config';

@Component({
  selector: 'app-product-card',
  imports: [CurrencyPipe, RouterLink, CfImagePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-card.html',
  styleUrl: './product-card.scss',
})
export class ProductCard {
  readonly config = inject(PRODUCT_VIEW_CONFIG);
  readonly isWholesale = this.config.audience === 'wholesale';

  product = input.required<ProductResponseFull>();
  priority = input(false);

  readonly thumbWidth = IMAGE_SIZES.thumb;

  slug = computed(() => productSlug(this.product()));
  link = computed(() => [this.config.basePath, 'products', this.slug()]);

  mainImageUrl = computed(() => {
    const images = this.product().images ?? [];
    return (images.find(i => i.mainImage) ?? images[0])?.url ?? null;
  });

  price = computed(() => {
    if (this.isWholesale) {
      const prices = (this.product().saleTemplates ?? []).map(t => t.unitPrice);
      return prices.length ? Math.min(...prices) : null;
    }
    return this.product().variants?.[0]?.price ?? null;
  });
}