import { CommonModule, DecimalPipe } from '@angular/common';
import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { ProductService } from '../../../products/services/product.service';
import { PRODUCT_VIEW_CONFIG } from '../../../products/config/product-view.config';
import { CartService } from '../../services/cart.service';
import { CartLine } from '../../models/cart-line.model';
import { OrderService } from '../../../orders/services/order.service';
import { GuestAuthService } from '../../../account/services/guest-auth.service';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import { IMAGE_SIZES } from '../../../../../shared/utils/image-url';

interface CreatedQuoteSummary {
  orderCode: string;
  publicOrderUrl: string;
  whatsappUrl: string;
  total: number;
}

@Component({
  selector: 'app-cart-page',
  imports: [CommonModule, DecimalPipe, RouterLink, CfImagePipe],
  templateUrl: './cart-page.html',
})
export class CartPage implements OnInit {
  private static readonly WHATSAPP_PHONE = '51996629113';

  readonly config = inject(PRODUCT_VIEW_CONFIG);
  readonly cart = inject(CartService);
  private readonly productService = inject(ProductService);
  private readonly orderService = inject(OrderService);
  private readonly guestAuth = inject(GuestAuthService);

  readonly imageWidth = IMAGE_SIZES.thumb;
  readonly lines = computed(() => this.cart.forAudience(this.config.audience));
  readonly availableLines = computed(() =>
    this.lines().filter(line => line.stock > 0 && line.quantity <= line.stock),
  );
  readonly subtotal = computed(() =>
    this.availableLines().reduce((sum, line) => sum + line.price * line.quantity, 0),
  );
  readonly needsAttention = computed(() =>
    this.lines().some(line => line.stock === 0 || line.quantity > line.stock),
  );
  readonly checkingStock = signal(false);
  readonly stockError = signal(false);
  readonly creatingQuote = signal(false);
  readonly quoteError = signal<string | null>(null);
  readonly createdQuote = signal<CreatedQuoteSummary | null>(null);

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

  goToCheckout(): void {
    const readyLines = this.availableLines();
    if (!readyLines.length || this.creatingQuote()) return;

    this.creatingQuote.set(true);
    this.quoteError.set(null);

    const payload = readyLines.map(line => ({
      productVariantId: line.variantId,
      quantity: line.quantity,
      saleTemplateId: line.saleTemplateId ?? null,
    }));

    this.orderService
      .createQuoteOrder(payload, this.guestAuth.currentUser()?.accessToken)
      .pipe(finalize(() => this.creatingQuote.set(false)))
      .subscribe({
        next: (res) => {
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          const publicOrderUrl = `${origin}/pedido/${res.publicToken}`;
          const message = [
            '¡Hola! Quisiera hacer un pedido 😊',
            `Código de cotización: ${res.orderCode}`,
            `Total estimado: S/ ${Number(res.total ?? 0).toFixed(2)}`,
            'Aquí puedes ver el detalle de mi pedido:',
            publicOrderUrl,
          ].join('\n');

          const whatsappUrl = `https://api.whatsapp.com/send?phone=${CartPage.WHATSAPP_PHONE}&text=${encodeURIComponent(message)}`;

          this.createdQuote.set({
            orderCode: res.orderCode,
            publicOrderUrl,
            whatsappUrl,
            total: Number(res.total ?? 0),
          });

          for (const line of readyLines) {
            this.cart.remove(line.key);
          }

          if (typeof window !== 'undefined') {
            window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
          }
        },
        error: (err) => {
          console.error(err);
          this.quoteError.set(err?.error?.message || 'No se pudo generar la cotización. Intenta nuevamente.');
        },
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
