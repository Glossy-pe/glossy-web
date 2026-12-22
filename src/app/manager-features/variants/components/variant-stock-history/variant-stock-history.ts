import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { VariantService } from '../../services/variant.service';
import { VariantStockHistory, VariantStockHistoryBatch, VariantStockHistoryUnit } from '../../models/variant-stock-history.model';
import { BoxPresentationService } from '../../../purchases/services/box-presentation.service';

@Component({
  selector: 'app-variant-stock-history',
  imports: [CommonModule],
  templateUrl: './variant-stock-history.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VariantStockHistoryComponent {
  productId = input.required<number>();
  boxConfigSaved = output<void>();
  stockChanged = output<void>();
  history = signal<VariantStockHistory | null>(null);
  loading = signal(false);
  error = signal('');
  currentPage = signal(0);
  readonly pageSize = 8;
  selectedUnitId = signal<number | null>(null);
  showRemovalForm = signal(false);
  showFoundForm = signal(false);
  removalVariantId = signal<number | null>(null);
  removalQuantity = signal(1);
  removalReason = signal<'LOST' | 'DAMAGED' | 'OTHER'>('LOST');
  removalNotes = signal('');
  savingRemoval = signal(false);
  foundVariantId = signal<number | null>(null);
  foundQuantity = signal(1);
  savingFound = signal(false);
  deletingId = signal<string | null>(null);
  syncingOrders = signal(false);
  showBulkDelete = signal(false);
  bulkDeleteTab = signal<'boxes' | 'units'>('boxes');
  selectedBatchIds = signal<number[]>([]);
  bulkDeleteQuantities = signal<Record<number, number>>({});
  bulkDeleting = signal(false);
  showInitialSetup = signal(false);
  initialBoxUnits = signal<number | null>(null);
  initialBoxCost = signal<number | null>(null);
  boxCostManuallyEdited = signal(false);
  initialBoxMode = signal<'MIXED_TONES' | 'SINGLE_TONE'>('MIXED_TONES');
  savingInitialSetup = signal(false);
  initialSetupNotice = signal('');
  notice = signal('');
  selectedUnit = computed(() => this.history()?.batches.flatMap(batch => batch.units)
    .find(unit => unit.id === this.selectedUnitId()) ?? null);
  pageCount = computed(() => Math.max(1, Math.ceil((this.history()?.batches.length ?? 0) / this.pageSize)));

  constructor(private variantService: VariantService, private boxPresentationService: BoxPresentationService) {
    effect(() => this.load(this.productId()));
  }

  load(productId: number): void {
    this.loading.set(true);
    this.error.set('');
    this.variantService.getStockHistory(productId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          this.history.set(result);
          if (this.removalVariantId() === null && result.variants.length) this.removalVariantId.set(result.variants[0].id);
          const firstLostVariant = result.variants.find(variant => this.lostUnitsForVariant(variant.id, result) > 0);
          if (firstLostVariant) this.foundVariantId.set(firstLostVariant.id);
          else if (this.foundVariantId() === null && result.variants.length) this.foundVariantId.set(result.variants[0].id);
          this.initialBoxUnits.set(result.boxUnits);
          this.boxCostManuallyEdited.set(result.costPerBox != null);
          const suggestedCost = result.costPerBox == null
            ? this.suggestedBoxCost(result.boxUnits, result)
            : result.costPerBox;
          this.initialBoxCost.set(suggestedCost);
          this.initialBoxMode.set(result.boxMode ?? 'MIXED_TONES');
          this.showInitialSetup.set(!result.boxConfigurationStored || !result.boxUnits || result.costPerBox == null);
          this.currentPage.update(page => Math.min(page, this.pageCount() - 1));
          if (!result.batches.some(batch => batch.units.some(unit => unit.id === this.selectedUnitId()))) {
            this.selectedUnitId.set(null);
          }
        },
        error: err => {
          console.error(err);
          this.error.set(err?.error?.message ?? 'No se pudo cargar el historial del stock.');
        },
      });
  }

  firstNonZeroVariantCost(history: VariantStockHistory): number | null {
    const active = history.variants.find(v => !v.deleted && v.cost != null && v.cost > 0);
    if (active?.cost != null) return active.cost;
    const any = history.variants.find(v => v.cost != null && v.cost > 0);
    return any?.cost ?? null;
  }

  suggestedBoxCost(units: number | null, history: VariantStockHistory): number | null {
    if (!units || units <= 0) return null;
    const unitCost = this.firstNonZeroVariantCost(history);
    if (unitCost == null) return null;
    return Math.round(units * unitCost * 100) / 100;
  }

  onInitialBoxUnitsInput(raw: string, history: VariantStockHistory): void {
    const units = raw === '' ? null : +raw;
    this.initialBoxUnits.set(units);
    if (history.costPerBox == null && !this.boxCostManuallyEdited()) {
      this.initialBoxCost.set(this.suggestedBoxCost(units, history));
    }
  }

  onInitialBoxCostInput(raw: string): void {
    const value = raw === '' ? null : +raw;
    this.initialBoxCost.set(value);
    this.boxCostManuallyEdited.set(value != null);
  }

  available(batch: VariantStockHistoryBatch): number {
    return batch.units.filter(unit => unit.state === 'AVAILABLE').length;
  }

  recordedBoxes(history: VariantStockHistory): number {
    return history.batches.filter(batch => ['BOX', 'UNITS', 'MANUAL_IN'].includes(batch.type)).length;
  }

  visibleBatches(history: VariantStockHistory): VariantStockHistoryBatch[] {
    const start = this.currentPage() * this.pageSize;
    return history.batches.slice(start, start + this.pageSize);
  }

  isPrimaryBatch(batch: VariantStockHistoryBatch, history: VariantStockHistory): boolean {
    return history.batches.find(candidate => this.available(candidate) > 0)?.id === batch.id;
  }

  /** El box principal (con stock activo) se muestra grande; los sin stock y los en espera se muestran compactos. */
  isCompactBatch(batch: VariantStockHistoryBatch, history: VariantStockHistory): boolean {
    if (this.available(batch) === 0) return true;
    return !this.isPrimaryBatch(batch, history);
  }

  previousPage(): void { this.currentPage.update(page => Math.max(0, page - 1)); }
  nextPage(): void { this.currentPage.update(page => Math.min(this.pageCount() - 1, page + 1)); }

  toggleUnit(unit: VariantStockHistoryUnit): void {
    this.selectedUnitId.set(this.selectedUnitId() === unit.id ? null : unit.id);
  }

  changeRemovalVariant(value: string): void {
    this.removalVariantId.set(Number(value) || null);
  }

  toggleRemovalForm(): void { this.showRemovalForm.update(value => !value); }

  changeRemovalReason(value: string): void {
    if (value === 'DAMAGED' || value === 'OTHER') this.removalReason.set(value);
    else this.removalReason.set('LOST');
  }

  saveRemoval(): void {
    const productId = this.productId();
    const variantId = this.removalVariantId();
    const quantity = this.removalQuantity();
    if (!variantId || !Number.isInteger(quantity) || quantity < 1) return;
    this.savingRemoval.set(true);
    this.notice.set('');
    this.variantService.removeStockUnits(productId, {
      variantId, quantity, reason: this.removalReason(), notes: this.removalNotes().trim() || undefined,
    }).pipe(finalize(() => this.savingRemoval.set(false))).subscribe({
      next: () => {
        this.notice.set('Retiro registrado y stock actualizado.');
        this.removalQuantity.set(1);
        this.removalNotes.set('');
        this.load(productId);
        this.stockChanged.emit();
      },
      error: error => this.notice.set(error?.error?.message ?? 'No se pudo registrar el retiro.'),
    });
  }

  totalAvailable(history: VariantStockHistory): number {
    return history.variants.reduce((total, variant) => total + variant.stock, 0);
  }

  selectedVariantStock(history: VariantStockHistory): number {
    return history.variants.find(variant => variant.id === this.removalVariantId())?.stock ?? 0;
  }

  lostUnitsForVariant(variantId: number, history = this.history()): number {
    return history?.batches.flatMap(batch => batch.units)
      .filter(unit => unit.variantId === variantId && unit.state === 'MANUAL'
        && unit.events.at(-1)?.type === 'LOST').length ?? 0;
  }

  selectedLostStock(history: VariantStockHistory): number {
    return this.lostUnitsForVariant(this.foundVariantId() ?? 0, history);
  }

  hasLostUnits(history: VariantStockHistory): boolean {
    return history.variants.some(variant => this.lostUnitsForVariant(variant.id, history) > 0);
  }

  toggleFoundForm(): void { this.showFoundForm.update(value => !value); }

  changeFoundVariant(value: string): void {
    this.foundVariantId.set(Number(value) || null);
    this.foundQuantity.set(1);
  }

  saveFound(): void {
    const productId = this.productId();
    const variantId = this.foundVariantId();
    const quantity = this.foundQuantity();
    if (!variantId || !Number.isInteger(quantity) || quantity < 1 || quantity > this.selectedLostStock(this.history()!)) return;
    this.savingFound.set(true);
    this.notice.set('');
    this.variantService.restoreFoundStockUnits(productId, { variantId, quantity })
      .pipe(finalize(() => this.savingFound.set(false)))
      .subscribe({
        next: () => {
          this.notice.set('Pieza encontrada y devuelta al stock.');
          this.foundQuantity.set(1);
          this.showFoundForm.set(false);
          this.load(productId);
        },
        error: err => this.notice.set(err?.error?.message ?? 'No se pudo devolver la pieza encontrada.'),
      });
  }

  openBoxRedefine(history: VariantStockHistory): void {
    this.initialBoxUnits.set(history.boxUnits);
    this.initialBoxCost.set(history.costPerBox);
    this.initialBoxMode.set(history.boxMode ?? 'MIXED_TONES');
    this.initialSetupNotice.set('');
    this.showInitialSetup.set(true);
  }

  cancelBoxRedefine(): void {
    this.showInitialSetup.set(false);
    this.initialSetupNotice.set('');
  }

  saveInitialBoxSetup(history: VariantStockHistory): void {
    const units = this.initialBoxUnits();
    const cost = this.initialBoxCost();
    const configuredTones = history.variants.filter(variant => !variant.deleted).length;
    if (!units || units < 1 || cost == null || cost < 0 || configuredTones < 1
        || (this.initialBoxMode() === 'MIXED_TONES' && units % configuredTones !== 0)) return;
    const isRedefining = history.boxConfigurationStored && history.batches.length > 0;
    if (isRedefining && !confirm('Al volver a definir las unidades y el precio del box, se desvinculará todo el historial de boxes de este producto (sin alterar órdenes ni stock real). ¿Continuar?')) {
      return;
    }
    this.savingInitialSetup.set(true);
    this.initialSetupNotice.set('');
    this.boxPresentationService.savePresentation(this.productId(), units, this.initialBoxMode(), cost, isRedefining)
      .pipe(finalize(() => this.savingInitialSetup.set(false)))
      .subscribe({
        next: () => {
          this.showInitialSetup.set(false);
          this.notice.set(isRedefining
            ? 'Box y precio actualizados; historial desvinculado. Presiona "Vincular órdenes y stock" para armarlo.'
            : 'Capacidad y costo guardados. El costo por unidad se calcula desde el costo del box.');
          this.load(this.productId());
          this.boxConfigSaved.emit();
        },
        error: err => this.initialSetupNotice.set(err?.error?.message ?? 'No se pudo guardar la capacidad inicial.'),
      });
  }

  activeVariantCount(history: VariantStockHistory): number {
    return history.variants.filter(variant => !variant.deleted).length;
  }

  canSaveInitialBoxSetup(history: VariantStockHistory): boolean {
    const units = this.initialBoxUnits();
    const cost = this.initialBoxCost();
    const activeVariants = this.activeVariantCount(history);
    return !this.savingInitialSetup() && units !== null && Number.isInteger(units) && units > 0
      && cost !== null && Number.isFinite(cost) && cost >= 0
      && activeVariants > 0
      && (this.initialBoxMode() === 'SINGLE_TONE' || units % activeVariants === 0);
  }

  variantsInBatch(batch: VariantStockHistoryBatch) {
    // A mixed box always shows the product's full tone template, including empty columns.
    const variants = this.history()?.variants ?? [];
    if ((batch.boxMode ?? this.history()?.boxMode) === 'MIXED_TONES') return variants;
    const variantIds = new Set(batch.units.map(unit => unit.variantId));
    return variants.filter(variant => variantIds.has(variant.id));
  }

  unitsForVariant(batch: VariantStockHistoryBatch, variantId: number): VariantStockHistoryUnit[] {
    return batch.units.filter(unit => unit.variantId === variantId)
      .sort((a, b) => a.unitNumber - b.unitNumber);
  }

  isMixedBox(batch: VariantStockHistoryBatch, history: VariantStockHistory): boolean {
    return (batch.boxMode ?? history.boxMode) === 'MIXED_TONES' && this.variantsInBatch(batch).length > 1;
  }

  rowsInBox(batch: VariantStockHistoryBatch, history: VariantStockHistory): number {
    const actualRows = Math.max(1, ...this.variantsInBatch(batch).map(variant => this.unitsForVariant(batch, variant.id).length));
    return Math.max(actualRows, history.unitsPerVariant ?? 0);
  }

  isFullBox(batch: VariantStockHistoryBatch, history: VariantStockHistory): boolean {
    if (this.isMixedBox(batch, history)) {
      const capacity = history.unitsPerVariant ?? 0;
      return capacity > 0 && history.variants.length > 1
        && history.variants.every(variant => this.unitsForVariant(batch, variant.id).length >= capacity);
    }
    const capacity = history.boxUnits ?? history.unitsPerVariant ?? 0;
    return capacity > 0 && batch.units.length >= capacity;
  }

  rowIndexes(batch: VariantStockHistoryBatch, history: VariantStockHistory): number[] {
    return Array.from({ length: this.rowsInBox(batch, history) }, (_, index) => index);
  }

  unitAt(batch: VariantStockHistoryBatch, history: VariantStockHistory, variantId: number, row: number): VariantStockHistoryUnit | null {
    const units = this.unitsForVariant(batch, variantId);
    const offset = this.rowsInBox(batch, history) - units.length;
    return row < offset ? null : units[row - offset] ?? null;
  }

  boxCellIndexes(batch: VariantStockHistoryBatch, history: VariantStockHistory): number[] {
    const capacity = history.unitsPerVariant ?? history.boxUnits ?? batch.units.length;
    return Array.from({ length: Math.max(capacity, batch.units.length) }, (_, index) => index);
  }

  unitAtBoxIndex(batch: VariantStockHistoryBatch, history: VariantStockHistory, index: number): VariantStockHistoryUnit | null {
    const offset = this.boxCellIndexes(batch, history).length - batch.units.length;
    return index < offset ? null : batch.units[index - offset] ?? null;
  }

  batchTitle(type: string): string {
    const titles: Record<string, string> = {
      OPENING: 'Saldo previo', BOX: 'BOX recibido', UNITS: 'Caja parcial · unidades recibidas',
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

  eventTitle(type: string): string {
    const titles: Record<string, string> = {
      RECEIVED: 'Unidad agregada', RESERVED: 'Reservada para orden',
      RETURNED: 'Devuelta al stock', LOST: 'Perdida / retirada', FOUND: 'Pieza encontrada y repuesta',
      DAMAGED: 'Dañada y retirada', MANUAL: 'Retiro manual',
    };
    return titles[type] ?? 'Movimiento';
  }

  canDeleteBatch(batch: VariantStockHistoryBatch): boolean {
    return batch.units.every(unit => unit.state !== 'ORDER');
  }

  deleteBatch(batch: VariantStockHistoryBatch): void {
    if (!this.canDeleteBatch(batch)) return;
    if (!confirm(`¿Eliminar el ${this.batchTitle(batch.type)} #${batch.id}? Se descontarán ${this.available(batch)} unidades disponibles del stock.`)) return;
    const key = `batch-${batch.id}`;
    this.deletingId.set(key);
    this.notice.set('');
    this.variantService.deleteStockBatch(this.productId(), batch.id)
      .pipe(finalize(() => this.deletingId.set(null)))
      .subscribe({
        next: () => {
          this.notice.set('Box eliminado y stock actualizado.');
          this.load(this.productId());
          this.stockChanged.emit();
        },
        error: err => this.notice.set(err?.error?.message ?? 'No se pudo eliminar el box.'),
      });
  }

  deleteUnit(unit: VariantStockHistoryUnit): void {
    if (unit.state === 'ORDER') return;
    if (!confirm(`¿Eliminar la unidad ${unit.toneName} #${unit.unitNumber} registrada por error?`)) return;
    const key = `unit-${unit.id}`;
    this.deletingId.set(key);
    this.notice.set('');
    this.variantService.deleteStockUnit(this.productId(), unit.id)
      .pipe(finalize(() => this.deletingId.set(null)))
      .subscribe({
        next: () => {
          this.selectedUnitId.set(null);
          this.notice.set('Unidad eliminada y stock actualizado.');
          this.load(this.productId());
          this.stockChanged.emit();
        },
        error: err => this.notice.set(err?.error?.message ?? 'No se pudo eliminar la unidad.'),
      });
  }

  // ── Eliminación en masa (boxes y unidades) ───────────────────────
  toggleBulkDelete(): void {
    const next = !this.showBulkDelete();
    this.showBulkDelete.set(next);
    if (!next) {
      this.selectedBatchIds.set([]);
      this.bulkDeleteQuantities.set({});
    }
  }

  deletableBatches(history: VariantStockHistory): VariantStockHistoryBatch[] {
    return history.batches.filter(batch => this.canDeleteBatch(batch));
  }

  isBatchSelected(batchId: number): boolean {
    return this.selectedBatchIds().includes(batchId);
  }

  toggleBatchSelection(batchId: number): void {
    this.selectedBatchIds.update(ids =>
      ids.includes(batchId) ? ids.filter(id => id !== batchId) : [...ids, batchId]
    );
  }

  selectAllDeletableBatches(history: VariantStockHistory): void {
    const allIds = this.deletableBatches(history).map(b => b.id);
    this.selectedBatchIds.set(allIds);
  }

  clearBatchSelection(): void {
    this.selectedBatchIds.set([]);
  }

  deleteSelectedBatches(): void {
    const ids = this.selectedBatchIds();
    if (!ids.length || this.bulkDeleting()) return;
    if (!confirm(`¿Eliminar ${ids.length} box(es) seleccionado(s)? Se descontará su stock disponible.`)) return;
    this.bulkDeleting.set(true);
    this.notice.set('');
    this.variantService.bulkDeleteStockBatches(this.productId(), ids)
      .pipe(finalize(() => this.bulkDeleting.set(false)))
      .subscribe({
        next: res => {
          this.selectedBatchIds.set([]);
          this.selectedUnitId.set(null);
          const skippedMsg = res.skippedBatches > 0 ? ` (${res.skippedBatches} omitido(s) por tener órdenes)` : '';
          this.notice.set(`Se eliminaron ${res.deletedBatches} box(es) y el stock fue actualizado${skippedMsg}.`);
          this.load(this.productId());
          this.stockChanged.emit();
        },
        error: err => this.notice.set(err?.error?.message ?? 'No se pudieron eliminar los boxes seleccionados.'),
      });
  }

  availableUnitsForVariant(variantId: number, history: VariantStockHistory): number {
    return history.batches.reduce(
      (sum, b) => sum + b.units.filter(u => u.variantId === variantId && u.state === 'AVAILABLE').length,
      0
    );
  }

  setBulkDeleteQuantity(variantId: number, raw: string, max: number): void {
    const parsed = Math.max(0, Math.min(max, Math.floor(Number(raw) || 0)));
    this.bulkDeleteQuantities.update(map => ({ ...map, [variantId]: parsed }));
  }

  setBulkDeleteAllForVariant(variantId: number, max: number): void {
    this.bulkDeleteQuantities.update(map => ({ ...map, [variantId]: max }));
  }

  clearBulkUnits(): void {
    this.bulkDeleteQuantities.set({});
  }

  totalBulkUnitsToDelete(): number {
    return Object.values(this.bulkDeleteQuantities()).reduce((sum, q) => sum + (q > 0 ? q : 0), 0);
  }

  deleteBulkUnits(): void {
    const total = this.totalBulkUnitsToDelete();
    if (total <= 0 || this.bulkDeleting()) return;
    const quantitiesByVariant: Record<number, number> = {};
    for (const [k, v] of Object.entries(this.bulkDeleteQuantities())) {
      if (v > 0) quantitiesByVariant[Number(k)] = v;
    }
    if (!confirm(`¿Eliminar ${total} unidad(es) disponible(s) del stock e historial? Se eliminarán las más recientes y los boxes que queden vacíos.`)) return;
    this.bulkDeleting.set(true);
    this.notice.set('');
    this.variantService.bulkDeleteStockUnits(this.productId(), { quantitiesByVariant })
      .pipe(finalize(() => this.bulkDeleting.set(false)))
      .subscribe({
        next: res => {
          this.bulkDeleteQuantities.set({});
          this.selectedUnitId.set(null);
          const skippedMsg = res.skippedUnits > 0 ? ` (${res.skippedUnits} no disponible(s))` : '';
          this.notice.set(`Se eliminaron ${res.deletedUnits} unidad(es) y el stock fue actualizado${skippedMsg}.`);
          this.load(this.productId());
          this.stockChanged.emit();
        },
        error: err => this.notice.set(err?.error?.message ?? 'No se pudieron eliminar las unidades.'),
      });
  }

  hasAnyBatches(history: VariantStockHistory): boolean {
    return history.batches.length > 0;
  }

  linkOrders(): void {
    const productId = this.productId();
    this.syncingOrders.set(true);
    this.notice.set('');
    this.variantService.linkOrdersToBoxes(productId)
      .pipe(finalize(() => this.syncingOrders.set(false)))
      .subscribe({
        next: res => {
          this.notice.set(res.unitsCount > 0
            ? `Se armaron ${res.batchesCount} box(es) con ${res.unitsCount} unidad(es) (órdenes primero, luego stock disponible).`
            : 'No hay órdenes activas ni stock disponible para vincular.');
          this.load(productId);
        },
        error: err => this.notice.set(err?.error?.message ?? 'No se pudieron vincular las órdenes y el stock.'),
      });
  }

  unlinkOrders(): void {
    const productId = this.productId();
    if (!confirm('¿Desvincular todo el historial de boxes de este producto? No se modificará ninguna orden ni el stock real; luego podrás presionar "Vincular órdenes y stock" para armarlos desde cero.')) return;
    this.syncingOrders.set(true);
    this.notice.set('');
    this.variantService.unlinkOrdersFromBoxes(productId)
      .pipe(finalize(() => this.syncingOrders.set(false)))
      .subscribe({
        next: res => {
          this.selectedUnitId.set(null);
          this.notice.set(`Se desvincularon ${res.batchesCount} box(es) (${res.unitsCount} unidades). Órdenes y stock real intactos.`);
          this.load(productId);
        },
        error: err => this.notice.set(err?.error?.message ?? 'No se pudo desvincular el historial.'),
      });
  }

  formatRelativeTime(dateStr: string | null | undefined): string {
    if (!dateStr) return 'Fecha desconocida';
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 45) return 'Hace un momento';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return diffMin === 1 ? 'Hace 1 minuto' : `Hace ${diffMin} minutos`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr === 1 ? 'Hace 1 hora' : `Hace ${diffHr} horas`;
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays < 7) return diffDays === 1 ? 'Hace 1 día' : `Hace ${diffDays} días`;
    return date.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}
