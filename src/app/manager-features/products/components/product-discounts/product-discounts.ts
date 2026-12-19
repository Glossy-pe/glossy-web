import { CommonModule } from '@angular/common';
import { Component, effect, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { VariantResponse } from '../../../variants/models/variant-response';
import { VariantService } from '../../../variants/services/variant.service';

@Component({
  selector: 'app-product-discounts',
  imports: [CommonModule, FormsModule],
  templateUrl: './product-discounts.html',
})
export class ProductDiscounts {
  productId = input.required<number>();
  variants = signal<VariantResponse[]>([]);
  selectedId = signal<number | null>(null);
  percent = signal(0);
  startAt = signal('');
  endAt = signal('');
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  notice = signal('');

  constructor(private readonly variantsService: VariantService) {
    effect(() => this.load(this.productId()));
  }

  load(productId: number): void {
    this.loading.set(true);
    this.variantsService.getByProductId(productId).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: variants => {
        this.variants.set(variants.filter(v => v.active !== false));
        if (this.selectedId() == null && variants.length) this.selectVariant(String(variants[0].id));
      },
      error: err => this.error.set(err?.error?.message ?? 'No se pudieron cargar las variantes.'),
    });
  }

  selectVariant(value: string): void {
    const id = Number(value) || null;
    this.selectedId.set(id);
    const variant = this.variants().find(v => v.id === id);
    this.percent.set(variant?.discountPercent ?? 0);
    this.startAt.set(variant?.discountStartAt?.slice(0, 16) ?? '');
    this.endAt.set(variant?.discountEndAt?.slice(0, 16) ?? '');
    this.notice.set('');
    this.error.set('');
  }

  selected() { return this.variants().find(v => v.id === this.selectedId()) ?? null; }
  hasDiscounts(): boolean { return this.variants().some(v => (v.discountPercent ?? 0) > 0); }

  discountedPrice(): number | null {
    const variant = this.selected();
    return variant ? Math.round(variant.price * (1 - this.percent() / 100) * 100) / 100 : null;
  }

  save(): void {
    const id = this.selectedId();
    const percent = this.percent();
    if (!id || !Number.isFinite(percent) || percent < 0 || percent > 80
        || (this.startAt() && this.endAt() && this.endAt() <= this.startAt())) return;
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    this.variantsService.saveDiscount(id, {
      discountPercent: percent,
      discountStartAt: percent ? (this.startAt() || null) : null,
      discountEndAt: percent ? (this.endAt() || null) : null,
    }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: updated => {
        this.variants.update(list => list.map(v => v.id === updated.id ? updated : v));
        this.notice.set(percent ? 'Descuento guardado.' : 'Descuento eliminado.');
      },
      error: err => this.error.set(err?.error?.message ?? 'No se pudo guardar el descuento.'),
    });
  }
}
