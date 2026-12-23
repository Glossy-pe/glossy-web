import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ProductResponseFull, SaleTemplate } from '../../products/models/product-response-full.model';
import { VariantResponseFull } from '../../variants/models/variant-response.full.mode';
import { Audience } from '../../products/config/product-view.config';
import { productSlug } from '../../../../shared/utils/slug';
import { CartLine } from '../models/cart-line.model';
import { GuestAuthService } from '../../account/services/guest-auth.service';

const ANONYMOUS_CART_KEY = 'glossy-cart-v1';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly guestAuth = inject(GuestAuthService);
  private activeStorageKey = this.storageKeyFor(this.guestAuth.currentUser());
  private accountSaveTimer: ReturnType<typeof setTimeout> | null = null;
  readonly lines = signal<CartLine[]>(this.readStorage(this.activeStorageKey));

  readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));

  constructor() {
    effect(() => {
      const session = this.guestAuth.currentUser();
      const nextKey = this.storageKeyFor(session);
      if (nextKey === this.activeStorageKey) return;
      this.activeStorageKey = nextKey;
      this.lines.set(this.readStorage(nextKey));
      if (session) this.syncAccountCart();
    });
    if (this.guestAuth.currentUser()) this.syncAccountCart();
  }

  add(product: ProductResponseFull, variant: VariantResponseFull, quantity: number, audience: Audience): boolean {
    if (variant.stock <= 0 || quantity <= 0) return false;
    const key = `${audience}:${variant.id}`;
    const existing = this.lines().find(line => line.key === key);
    const nextQuantity = Math.min(variant.stock, (existing?.quantity ?? 0) + quantity);
    if (existing && nextQuantity === existing.quantity) return false;

    const productImage = product.images?.find(image => image.mainImage) ?? product.images?.[0];
    const variantImage = variant.images?.find(image => image.mainImage) ?? variant.images?.[0];
    const line: CartLine = {
      key,
      productId: product.id,
      productName: product.name,
      productSlug: productSlug(product),
      variantId: variant.id,
      toneName: variant.toneName,
      price: variant.price,
      regularPrice: variant.regularPrice ?? variant.price,
      quantity: nextQuantity,
      stock: variant.stock,
      imageUrl: variantImage?.url ?? productImage?.url ?? null,
      audience,
    };

    this.setLines(existing
      ? this.lines().map(item => item.key === key ? line : item)
      : [...this.lines(), line]);
    return true;
  }

  addTemplate(product: ProductResponseFull, template: SaleTemplate, audience: Audience): number {
    const variants = product.variants ?? [];
    if (!template.items?.length) return 0;

    // Verifica que todos los tonos de la plantilla tengan stock suficiente
    const resolved = template.items.map(item => ({
      item,
      variant: variants.find(v => v.id === item.variantId),
    }));
    if (resolved.some(r => !r.variant || r.variant.stock < r.item.quantity)) {
      return 0;
    }

    const productImage = product.images?.find(image => image.mainImage) ?? product.images?.[0];
    let nextLines = [...this.lines()];
    let addedUnits = 0;

    for (const { item, variant } of resolved) {
      if (!variant) continue;
      const key = `${audience}:tpl:${template.id}:${variant.id}`;
      const existing = nextLines.find(l => l.key === key);
      const nextQuantity = Math.min(variant.stock, (existing?.quantity ?? 0) + item.quantity);
      const delta = nextQuantity - (existing?.quantity ?? 0);
      if (delta <= 0) continue;

      const variantImage = variant.images?.find(image => image.mainImage) ?? variant.images?.[0];
      const line: CartLine = {
        key,
        productId: product.id,
        productName: product.name,
        productSlug: productSlug(product),
        variantId: variant.id,
        toneName: variant.toneName,
        price: template.unitPrice,
        regularPrice: variant.regularPrice ?? variant.price,
        saleTemplateId: template.id,
        templateName: template.name,
        quantity: nextQuantity,
        stock: variant.stock,
        imageUrl: variantImage?.url ?? productImage?.url ?? null,
        audience,
      };

      nextLines = existing
        ? nextLines.map(l => (l.key === key ? line : l))
        : [...nextLines, line];
      addedUnits += delta;
    }

    if (addedUnits > 0) {
      this.setLines(nextLines);
    }
    return addedUnits;
  }

  forAudience(audience: Audience): CartLine[] {
    return this.lines().filter(line => line.audience === audience);
  }

  setQuantity(key: string, quantity: number): void {
    this.setLines(this.lines().map(line => {
      if (line.key !== key || line.stock <= 0) return line;
      return { ...line, quantity: Math.max(1, Math.min(Math.floor(quantity), line.stock)) };
    }));
  }

  remove(key: string): void {
    this.setLines(this.lines().filter(line => line.key !== key));
  }

  updateAvailability(key: string, stock: number, price?: number, regularPrice?: number): void {
    const safeStock = Math.max(0, stock);
    this.setLines(this.lines().map(line => line.key === key
      ? {
          ...line,
          stock: safeStock,
          quantity: safeStock > 0 ? Math.min(line.quantity, safeStock) : line.quantity,
          ...(price == null || line.saleTemplateId ? {} : { price }),
          ...(regularPrice == null || line.saleTemplateId ? {} : { regularPrice }),
        }
      : line));
  }

  clearAudience(audience: Audience): void {
    this.setLines(this.lines().filter(line => line.audience !== audience));
  }

  private setLines(lines: CartLine[]): void {
    this.lines.set(lines);
    try {
      localStorage.setItem(this.activeStorageKey, JSON.stringify(lines));
    } catch {
      // El carrito sigue disponible en memoria si el almacenamiento está bloqueado.
    }
    if (this.guestAuth.isAuthenticated()) this.queueAccountSave(lines);
  }

  private readStorage(storageKey: string): CartLine[] {
    try {
      const value = localStorage.getItem(storageKey);
      const parsed = value ? JSON.parse(value) : [];
      return Array.isArray(parsed)
        ? parsed.filter(this.isCartLine).map(line => ({ ...line, stock: Number(line.stock) || 0 }))
        : [];
    } catch {
      return [];
    }
  }

  private syncAccountCart(): void {
    const accountKey = this.activeStorageKey;
    const localAccountLines = this.readStorage(accountKey);
    const anonymousLines = this.readStorage(ANONYMOUS_CART_KEY);
    this.guestAuth.getCart().subscribe({
      next: remoteLines => {
        if (accountKey !== this.activeStorageKey) return;
        const merged = this.mergeCartLines(remoteLines, localAccountLines, anonymousLines);
        this.setLines(merged);
        try { localStorage.removeItem(ANONYMOUS_CART_KEY); } catch { /* local cart remains in memory */ }
      },
      error: () => {
        if (accountKey !== this.activeStorageKey) return;
        const merged = this.mergeCartLines(localAccountLines, anonymousLines);
        this.setLines(merged);
        try { localStorage.removeItem(ANONYMOUS_CART_KEY); } catch { /* account copy remains saved */ }
      },
    });
  }

  private mergeCartLines(remote: CartLine[], localAccount: CartLine[] = [], anonymous: CartLine[] = []): CartLine[] {
    const result = new Map<string, CartLine>();
    for (const line of [...remote, ...localAccount]) {
      const normalizedLine = { ...line, stock: Number(line.stock) || 0 };
      const existing = result.get(line.key);
      result.set(normalizedLine.key, existing
        ? {
            ...normalizedLine,
            stock: Math.max(Number(existing.stock) || 0, normalizedLine.stock),
            quantity: Math.max(existing.quantity, normalizedLine.quantity),
          }
        : normalizedLine);
    }
    for (const line of anonymous) {
      const normalizedLine = { ...line, stock: Number(line.stock) || 0 };
      const existing = result.get(normalizedLine.key);
      if (!existing) {
        result.set(normalizedLine.key, normalizedLine);
        continue;
      }
      const stock = Math.max(Number(existing.stock) || 0, normalizedLine.stock);
      const quantity = existing.quantity + normalizedLine.quantity;
      result.set(normalizedLine.key, { ...existing, stock, quantity: stock > 0 ? Math.min(quantity, stock) : quantity });
    }
    return [...result.values()];
  }

  private queueAccountSave(lines: CartLine[]): void {
    if (this.accountSaveTimer) clearTimeout(this.accountSaveTimer);
    const snapshot = lines.map(line => ({ ...line }));
    this.accountSaveTimer = setTimeout(() => {
      if (this.guestAuth.isAuthenticated()) this.guestAuth.saveCart(snapshot).subscribe({ error: err => console.error('No se pudo sincronizar el carrito de cliente', err) });
    }, 300);
  }

  private storageKeyFor(session: { username: string } | null): string {
    return session ? `glossy-cart-user-${encodeURIComponent(session.username)}` : ANONYMOUS_CART_KEY;
  }

  private isCartLine(value: unknown): value is CartLine {
    if (!value || typeof value !== 'object') return false;
    const line = value as Partial<CartLine>;
    return typeof line.key === 'string'
      && typeof line.productId === 'number'
      && typeof line.variantId === 'number'
      && typeof line.quantity === 'number'
      && (line.audience === 'retail' || line.audience === 'wholesale');
  }
}
