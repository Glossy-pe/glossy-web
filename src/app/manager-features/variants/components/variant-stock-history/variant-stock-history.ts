import { CommonModule } from '@angular/common';
import { Component, effect, input, signal } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { VariantService } from '../../services/variant.service';
import { VariantStockHistory, VariantStockHistoryBatch, VariantStockHistoryUnit } from '../../models/variant-stock-history.model';

@Component({
  selector: 'app-variant-stock-history',
  imports: [CommonModule],
  templateUrl: './variant-stock-history.html',
})
export class VariantStockHistoryComponent {
  productId = input.required<number>();
  history = signal<VariantStockHistory | null>(null);
  loading = signal(false);
  error = signal('');

  constructor(private variantService: VariantService) {
    effect(() => this.load(this.productId()));
  }

  load(productId: number): void {
    this.loading.set(true);
    this.error.set('');
    this.variantService.getStockHistory(productId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => this.history.set(result),
        error: err => {
          console.error(err);
          this.error.set(err?.error?.message ?? 'No se pudo cargar el historial del stock.');
        },
      });
  }

  available(batch: VariantStockHistoryBatch): number {
    return batch.units.filter(unit => unit.state === 'AVAILABLE').length;
  }

  recordedBoxes(history: VariantStockHistory): number {
    return history.batches.filter(batch => batch.type === 'BOX').length;
  }

  totalAvailable(history: VariantStockHistory): number {
    return history.variants.reduce((total, variant) => total + variant.stock, 0);
  }

  variantsInBatch(batch: VariantStockHistoryBatch) {
    const variantIds = new Set(batch.units.map(unit => unit.variantId));
    return (this.history()?.variants ?? []).filter(variant => variantIds.has(variant.id));
  }

  unitsForVariant(batch: VariantStockHistoryBatch, variantId: number): VariantStockHistoryUnit[] {
    return batch.units.filter(unit => unit.variantId === variantId)
      .sort((a, b) => a.unitNumber - b.unitNumber);
  }

  batchTitle(type: string): string {
    const titles: Record<string, string> = {
      OPENING: 'Saldo previo', BOX: 'BOX recibido', UNITS: 'Unidades recibidas',
      MANUAL_IN: 'Ingreso manual', RECONCILIATION: 'Ajuste de saldo', ORDER_RETURN: 'Devolución',
    };
    return titles[type] ?? 'Movimiento de stock';
  }

  unitTitle(unit: VariantStockHistoryUnit): string {
    if (unit.state === 'ORDER') {
      return `${unit.orderCode ?? 'Orden'} · ${unit.customerName ?? 'Cliente'}${unit.orderDate ? ` · ${new Date(unit.orderDate).toLocaleDateString()}` : ''}`;
    }
    if (unit.state === 'MANUAL') return unit.manualNote ?? 'Unidad retirada por ajuste manual';
    return `Unidad disponible · ${unit.toneName}`;
  }
}
