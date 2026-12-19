import { CommonModule } from '@angular/common';
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, forkJoin } from 'rxjs';
import { VariantResponse } from '../../../variants/models/variant-response';
import { VariantService } from '../../../variants/services/variant.service';
import { BoxPresentationService } from '../../../purchases/services/box-presentation.service';
import { PurchaseService } from '../../../purchases/services/pucharse.service';
import { BoxPresentationResponse } from '../../../purchases/models/box-presentation.model';

type StockEntryMode = 'BOX' | 'PARTIAL';
type PartialTarget = 'NEW' | 'EXISTING';

@Component({
  selector: 'app-product-stock-entry',
  imports: [CommonModule, FormsModule],
  templateUrl: './product-stock-entry.html',
})
export class ProductStockEntryComponent {
  productId = input.required<number>();
  saved = output<void>();

  presentation = signal<BoxPresentationResponse | null>(null);
  variants = signal<VariantResponse[]>([]);
  loading = signal(true);
  mode = signal<StockEntryMode>('BOX');
  partialTarget = signal<PartialTarget>('NEW');
  boxCount = signal<number | null>(1);
  boxesByTone = signal<Record<number, number>>({});
  unitsByTone = signal<Record<number, number>>({});
  unitCost = computed(() => {
    const p = this.presentation();
    return p?.costPerBox != null && p.totalUnits > 0 ? p.costPerBox / p.totalUnits : null;
  });
  notes = signal('');
  savingRequest = signal(false);
  error = signal('');
  notice = signal('');

  activeVariants = computed(() =>
    this.variants()
      .filter(v => !v.deleted)
      .sort((a, b) => {
        const posA = a.position ?? Number.MAX_SAFE_INTEGER;
        const posB = b.position ?? Number.MAX_SAFE_INTEGER;
        return posA !== posB ? posA - posB : a.id - b.id;
      }),
  );
  selectedBoxCount = computed(() => Object.values(this.boxesByTone()).reduce((a, b) => a + b, 0));
  partialUnitCount = computed(() => Object.values(this.unitsByTone()).reduce((a, b) => a + b, 0));

  constructor(
    private readonly variantService: VariantService,
    private readonly presentationService: BoxPresentationService,
    private readonly purchaseService: PurchaseService,
  ) {
    effect(() => this.load(this.productId()));
  }

  private load(productId: number): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      presentation: this.presentationService.getPresentation(productId),
      variants: this.variantService.getByProductId(productId),
    }).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: ({ presentation, variants }) => {
        this.presentation.set(presentation);
        this.variants.set(variants);
        this.boxesByTone.set(Object.fromEntries(variants.map(v => [v.id, 0])));
        this.unitsByTone.set(Object.fromEntries(variants.map(v => [v.id, 0])));
      },
      error: err => {
        this.presentation.set(null);
        this.error.set(err?.error?.message ?? 'Configura capacidad y costo en el historial de stock.');
      },
    });
  }

  setBoxCount(variantId: number, value: number): void {
    this.boxesByTone.update(current => ({ ...current, [variantId]: this.clamped(value, 0, 100) }));
  }

  setUnitCount(variantId: number, value: number): void {
    const presentation = this.presentation();
    const max = this.partialTarget() === 'EXISTING'
      ? 500
      : presentation?.boxMode === 'SINGLE_TONE'
        ? presentation.totalUnits
        : presentation?.unitsPerVariant ?? 0;
    this.unitsByTone.update(current => {
      const next = { ...current };
      if (this.partialTarget() === 'NEW' && presentation?.boxMode === 'SINGLE_TONE' && value > 0) {
        for (const id of Object.keys(next)) next[Number(id)] = 0;
      }
      next[variantId] = this.clamped(value, 0, max);
      return next;
    });
  }

  private clamped(value: number, min: number, max: number): number {
    return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.trunc(value))) : min;
  }

  canRegisterBoxes(): boolean {
    const presentation = this.presentation();
    const countValid = presentation?.boxMode === 'SINGLE_TONE'
      ? this.selectedBoxCount() > 0 && this.selectedBoxCount() <= 100
      : Number.isInteger(this.boxCount()) && (this.boxCount() ?? 0) >= 1 && (this.boxCount() ?? 101) <= 100;
    return !!presentation?.valid && countValid && presentation.costPerBox !== null
      && presentation.costPerBox >= 0 && !this.savingRequest();
  }

  canRegisterPartial(): boolean {
    const presentation = this.presentation();
    if (!presentation?.valid || this.partialUnitCount() <= 0 || this.unitCost() === null || this.unitCost()! < 0 || this.savingRequest()) {
      return false;
    }
    if (this.partialTarget() === 'EXISTING') return true;
    return this.partialUnitCount() <= presentation.totalUnits
      && Object.values(this.unitsByTone()).every(q => q <= (presentation.boxMode === 'SINGLE_TONE'
        ? presentation.totalUnits : presentation.unitsPerVariant ?? 0));
  }

  registerBoxes(): void {
    if (!this.canRegisterBoxes()) return;
    const presentation = this.presentation()!;
    this.beginSave();
    this.purchaseService.registerBoxes({
      productId: this.productId(),
      boxCount: presentation.boxMode === 'MIXED_TONES' ? this.boxCount()! : undefined,
      variantBoxes: presentation.boxMode === 'SINGLE_TONE'
        ? this.activeVariants().map(v => ({ variantId: v.id, boxCount: this.boxesByTone()[v.id] ?? 0 }))
        : undefined,
      costPerBox: presentation.costPerBox!,
      notes: this.notes().trim() || undefined,
    }).pipe(finalize(() => this.savingRequest.set(false))).subscribe({
      next: () => {
        this.notice.set('Boxes registrados y stock actualizado.');
        this.boxCount.set(1);
        this.boxesByTone.update(counts => Object.fromEntries(Object.keys(counts).map(id => [id, 0])));
        this.notes.set('');
        this.saved.emit();
      },
      error: err => this.error.set(err?.error?.message ?? 'No se pudieron registrar los boxes.'),
    });
  }

  registerPartial(): void {
    if (!this.canRegisterPartial()) return;
    const distribute = this.partialTarget() === 'EXISTING';
    this.beginSave();
    this.purchaseService.create({
      productId: this.productId(),
      type: 'UNIT',
      distributeIntoExistingBoxes: distribute,
      notes: this.notes().trim() || (distribute
        ? 'Unidades repartidas en boxes existentes'
        : 'Ingreso de unidades para nuevo box parcial'),
      items: Object.entries(this.unitsByTone())
        .filter(([, quantity]) => quantity > 0)
        .map(([variantId, quantity]) => ({ variantId: Number(variantId), quantity, unitCost: this.unitCost()! })),
    }).pipe(finalize(() => this.savingRequest.set(false))).subscribe({
      next: () => {
        this.notice.set(distribute
          ? 'Unidades repartidas en boxes existentes y stock actualizado.'
          : 'Unidades agregadas en nuevo box parcial y stock actualizado.');
        this.unitsByTone.update(counts => Object.fromEntries(Object.keys(counts).map(id => [id, 0])));
        this.notes.set('');
        this.saved.emit();
      },
      error: err => this.error.set(err?.error?.message ?? 'No se pudieron agregar las unidades.'),
    });
  }

  private beginSave(): void {
    this.error.set('');
    this.notice.set('');
    this.savingRequest.set(true);
  }
}
