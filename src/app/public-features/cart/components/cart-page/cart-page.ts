import { CommonModule, DecimalPipe } from '@angular/common';
import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ProductService } from '../../../products/services/product.service';
import { PRODUCT_VIEW_CONFIG } from '../../../products/config/product-view.config';
import { CartService } from '../../services/cart.service';
import { CartLine } from '../../models/cart-line.model';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import { IMAGE_SIZES } from '../../../../../shared/utils/image-url';

@Component({
  selector: 'app-cart-page',
  imports: [CommonModule, DecimalPipe, RouterLink, CfImagePipe],
  templateUrl: './cart-page.html',
})
export class CartPage implements OnInit {
  readonly config = inject(PRODUCT_VIEW_CONFIG);
  readonly cart = inject(CartService);
  private readonly productService = inject(ProductService);

  readonly imageWidth = IMAGE_SIZES.thumb;
  readonly lines = computed(() => this.cart.forAudience(this.config.audience));
  readonly subtotal = computed(() => this.lines()
    .filter(line => line.stock > 0 && line.quantity <= line.stock)
    .reduce((sum, line) => sum + line.price * line.quantity, 0));
  readonly needsAttention = computed(() => this.lines().some(line => line.stock === 0 || line.quantity > line.stock));
  readonly checkingStock = signal(false);
  readonly stockError = signal(false);

  ngOnInit(): void {
    this.refreshStock();
  }

  @HostListener('window:focus')
  onWindowFocus(): void {
    this.refreshStock();
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (document.visibilityState === 'visible') this.refreshStock();
  }

  refreshStock(): void {
    const currentLines = this.lines();
    if (!currentLines.length || this.checkingStock()) return;

    this.checkingStock.set(true);
    this.stockError.set(false);
    const productIds = [...new Set(currentLines.map(line => line.productId))];
    forkJoin(productIds.map(id => this.productService.getById(id, this.config.audience)
      .pipe(catchError(() => of(null)))))
      .subscribe(products => {
        let failed = false;
        for (let index = 0; index < products.length; index++) {
          const product = products[index];
          const relatedLines = currentLines.filter(line => line.productId === productIds[index]);
          if (!product) {
            failed = true;
            continue;
          }
          for (const line of relatedLines) {
            const variant = product.variants.find(item => item.id === line.variantId);
            if (variant) this.cart.updateAvailability(line.key, variant.stock, variant.price);
            else this.cart.updateAvailability(line.key, 0);
          }
        }
        this.stockError.set(failed);
        this.checkingStock.set(false);
      });
  }

  decrement(line: CartLine): void {
    this.cart.setQuantity(line.key, line.quantity - 1);
  }

  increment(line: CartLine): void {
    this.cart.setQuantity(line.key, line.quantity + 1);
  }

  remove(line: CartLine): void {
    this.cart.remove(line.key);
  }
}
