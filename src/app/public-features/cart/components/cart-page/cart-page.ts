import { CommonModule, DecimalPipe } from '@angular/common';
import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { ProductService } from '../../../products/services/product.service';
import { PRODUCT_VIEW_CONFIG } from '../../../products/config/product-view.config';
import { CartService } from '../../services/cart.service';
import { CartLine } from '../../models/cart-line.model';
import { ActiveWebDiscountResponse, CouponValidationResponse, OrderService } from '../../../orders/services/order.service';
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

  readonly activeWebDiscount = signal<ActiveWebDiscountResponse | null>(null);
  readonly couponInput = signal('');
  readonly appliedCoupon = signal<CouponValidationResponse | null>(null);
  readonly validatingCoupon = signal(false);
  readonly couponError = signal<string | null>(null);

  readonly eligibleLines = computed(() =>
    this.availableLines().filter(line => !line.saleTemplateId),
  );
  readonly templateSubtotal = computed(() =>
    this.availableLines()
      .filter(line => !!line.saleTemplateId)
      .reduce((sum, line) => sum + line.price * line.quantity, 0),
  );
  readonly eligibleAutoSubtotal = computed(() =>
    this.eligibleLines().reduce((sum, line) => sum + line.price * line.quantity, 0),
  );
  readonly eligibleBaseSubtotal = computed(() =>
    this.eligibleLines().reduce((sum, line) => sum + (line.regularPrice ?? line.price) * line.quantity, 0),
  );

  readonly couponEligibleTotal = computed(() => {
    const base = this.eligibleBaseSubtotal();
    const coupon = this.appliedCoupon();
    if (!coupon || base <= 0) return this.eligibleAutoSubtotal();
    const disc = coupon.discountType === 'FIXED'
      ? Math.min(coupon.discountValue, base)
      : +(base * (coupon.discountValue / 100)).toFixed(2);
    return Math.max(0, +(base - disc).toFixed(2));
  });

  /** No acumulable: el cupón solo reemplaza el descuento automático si sobre el precio base da un menor total. */
  readonly couponWins = computed(() =>
    !!this.appliedCoupon()
    && this.eligibleLines().length > 0
    && this.couponEligibleTotal() < this.eligibleAutoSubtotal(),
  );

  readonly finalTotal = computed(() => {
    const eligibleTotal = this.couponWins()
      ? this.couponEligibleTotal()
      : this.eligibleAutoSubtotal();
    return +(eligibleTotal + this.templateSubtotal()).toFixed(2);
  });

  readonly couponExtraSavings = computed(() =>
    this.couponWins()
      ? Math.max(0, +(this.eligibleAutoSubtotal() - this.couponEligibleTotal()).toFixed(2))
      : 0,
  );

  readonly promoTermsList = computed<{ title: string; text: string }[]>(() => {
    const list: { title: string; text: string }[] = [];
    const web = this.activeWebDiscount();
    if (web?.active && web.terms?.trim()) {
      list.push({ title: web.name || 'Promoción web', text: web.terms.trim() });
    }
    const coupon = this.appliedCoupon();
    if (coupon?.terms?.trim()) {
      list.push({ title: `Cupón ${coupon.code}`, text: coupon.terms.trim() });
    }
    return list;
  });

  ngOnInit(): void {
    this.refreshStock();
    this.orderService.getActiveWebDiscount().subscribe({
      next: res => this.activeWebDiscount.set(res?.active ? res : null),
      error: () => {},
    });
  }

  applyCoupon(): void {
    const code = this.couponInput().trim().toUpperCase();
    if (!code || this.validatingCoupon()) return;
    if (this.eligibleLines().length === 0) {
      this.couponError.set('Los cupones no aplican sobre promos o packs por plantilla.');
      return;
    }
    this.validatingCoupon.set(true);
    this.couponError.set(null);
    this.orderService
      .validateCoupon(code, this.eligibleBaseSubtotal())
      .pipe(finalize(() => this.validatingCoupon.set(false)))
      .subscribe({
        next: res => {
          this.appliedCoupon.set(res);
          this.couponInput.set(res.code);
        },
        error: err => {
          this.appliedCoupon.set(null);
          this.couponError.set(err?.error?.message || 'Cupón inválido o no aplicable.');
        },
      });
  }

  removeCoupon(): void {
    this.appliedCoupon.set(null);
    this.couponInput.set('');
    this.couponError.set(null);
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
            if (variant) this.cart.updateAvailability(line.key, variant.stock, variant.price, variant.regularPrice ?? variant.price);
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
      .createQuoteOrder(
        payload,
        this.guestAuth.currentUser()?.accessToken,
        this.couponWins() ? this.appliedCoupon()?.code ?? null : null
      )
      .pipe(finalize(() => this.creatingQuote.set(false)))
      .subscribe({
        next: (res) => {
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          const publicOrderUrl = `${origin}/pedido/${res.publicToken}`;
          const couponLine = this.couponWins() && this.appliedCoupon()
            ? `Cupón aplicado: ${this.appliedCoupon()!.code}`
            : null;
          const message = [
            '¡Hola! Quisiera hacer un pedido 😊',
            `Código de cotización: ${res.orderCode}`,
            ...(couponLine ? [couponLine] : []),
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
