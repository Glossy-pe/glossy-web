import { ChangeDetectionStrategy, Component, Input, OnInit, output, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { VariantService } from '../../services/variant.service';
import { VariantResponse } from '../../models/variant-response';
import { VariantRequest } from '../../models/variant.request';
import { BoxPresentationService } from '../../../purchases/services/box-presentation.service';

@Component({
  selector: 'app-variant-list',
  imports: [CommonModule, RouterLink],
  templateUrl: './variant-list.html',
  styleUrl: './variant-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VariantList implements OnInit {
  @Input({ required: true }) productId!: number;
  @Input() initialVariants?: VariantResponse[] | null;
  @Input() showCreateAction = true;

  readonly variantsChanged = output<void>();

  variants = signal<VariantResponse[]>([]);
  isLoading = signal(false);
  hasError = signal(false);
  isDeleting = signal(false);
  deleteError = signal('');
  variantToDelete = signal<VariantResponse | null>(null);

  // ── Modal editar stock en masa (con reparto opcional por box) ────
  showBulkStockModal = signal(false);
  isSavingBulkStock = signal(false);
  bulkStockError = signal('');
  bulkStockValues = signal<Record<number, number>>({});

  // Opcional: unidades por box (persistido en box_presentation)
  loadingBoxConfig = signal(false);
  savedUnitsPerBox = signal<number | null>(null);
  unitsPerBoxInput = signal<number | null>(null);
  boxCountInput = signal<number>(1);
  isSavingBoxConfig = signal(false);
  boxConfigMessage = signal('');

  // ── Modal creación ───────────────────────────────────────────────
  showModal = signal(false);
  isCreating = signal(false);
  createError = signal('');
  createForm = signal<VariantRequest>({
    toneName: '',
    toneCode: '#ff8da1',
    cost: 0,
    price: 0,
    stock: 0,
    position: 1,
    active: true,
    productId: 0,
  });

  constructor(
    private variantService: VariantService,
    private boxPresentationService: BoxPresentationService,
    private router: Router
  ) {}

  ngOnInit(): void {
    if (this.initialVariants != null) {
      this.variants.set(this.initialVariants);
    } else {
      this.loadVariants();
    }
  }

  sortedVariants = computed(() =>
    [...this.variants()].sort((a, b) => {
      const posA = a.position ?? Number.MAX_SAFE_INTEGER;
      const posB = b.position ?? Number.MAX_SAFE_INTEGER;
      return posA - posB || a.id - b.id;
    })
  );

  bulkEditChanges = computed(() => {
    const values = this.bulkStockValues();
    return this.sortedVariants()
      .map((v) => ({
        variant: v,
        nextStock: values[v.id] ?? v.stock,
        delta: (values[v.id] ?? v.stock) - v.stock,
      }))
      .filter((item) => item.delta !== 0);
  });

  bulkEditNetDelta = computed(() =>
    this.bulkEditChanges().reduce((sum, item) => sum + item.delta, 0)
  );

  boxDistributionPreview = computed(() => {
    const unitsPerBox = this.unitsPerBoxInput();
    const boxes = this.boxCountInput();
    const count = this.sortedVariants().length;
    if (!unitsPerBox || unitsPerBox < 1 || !boxes || boxes < 1 || count === 0) return null;
    const total = unitsPerBox * boxes;
    const base = Math.floor(total / count);
    const remainder = total % count;
    return { total, base, remainder, count };
  });

  boxConfigDirty = computed(() => {
    const current = this.unitsPerBoxInput();
    return current !== null && current >= 1 && current !== this.savedUnitsPerBox();
  });

  loadVariants(): void {
    this.isLoading.set(true);
    this.hasError.set(false);

    this.variantService
      .getByProductId(this.productId)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (data) => this.variants.set(data),
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
  }

  goToDetail(variantId: number): void {
    this.router.navigate(['/manager/products', this.productId, 'variants', variantId]);
  }

  // ── Editar stock en masa ─────────────────────────────────────────
  openBulkStockModal(): void {
    const initial: Record<number, number> = {};
    for (const v of this.sortedVariants()) {
      initial[v.id] = v.stock;
    }
    this.bulkStockValues.set(initial);
    this.bulkStockError.set('');
    this.boxConfigMessage.set('');
    this.boxCountInput.set(1);
    this.showBulkStockModal.set(true);

    this.loadingBoxConfig.set(true);
    this.boxPresentationService
      .getPresentation(this.productId)
      .pipe(
        catchError(() => of(null)),
        finalize(() => this.loadingBoxConfig.set(false))
      )
      .subscribe((pres) => {
        const total = pres?.totalUnits ?? null;
        this.savedUnitsPerBox.set(total);
        this.unitsPerBoxInput.set(total);
      });
  }

  closeBulkStockModal(): void {
    if (this.isSavingBulkStock()) return;
    this.showBulkStockModal.set(false);
  }

  bulkStockValue(variant: VariantResponse): number {
    return this.bulkStockValues()[variant.id] ?? variant.stock;
  }

  setBulkStockValue(variantId: number, raw: string | number): void {
    const parsed = Math.max(0, Math.floor(Number(raw) || 0));
    this.bulkStockValues.update((map) => ({ ...map, [variantId]: parsed }));
  }

  stepBulkStockValue(variant: VariantResponse, delta: number): void {
    const current = this.bulkStockValue(variant);
    this.setBulkStockValue(variant.id, current + delta);
  }

  resetBulkStockValues(): void {
    const reset: Record<number, number> = {};
    for (const v of this.sortedVariants()) {
      reset[v.id] = v.stock;
    }
    this.bulkStockValues.set(reset);
  }

  onUnitsPerBoxChange(raw: string): void {
    this.boxConfigMessage.set('');
    const trimmed = raw.trim();
    if (!trimmed) {
      this.unitsPerBoxInput.set(null);
      return;
    }
    const n = Math.floor(Number(trimmed));
    this.unitsPerBoxInput.set(Number.isFinite(n) && n > 0 ? n : null);
  }

  onBoxCountChange(raw: string): void {
    const n = Math.floor(Number(raw));
    this.boxCountInput.set(Number.isFinite(n) && n >= 1 ? n : 1);
  }

  saveUnitsPerBox(): void {
    const units = this.unitsPerBoxInput();
    if (!units || units < 1 || this.isSavingBoxConfig()) return;

    this.isSavingBoxConfig.set(true);
    this.boxConfigMessage.set('');
    this.boxPresentationService
      .savePresentation(this.productId, units, 'MIXED_TONES')
      .pipe(finalize(() => this.isSavingBoxConfig.set(false)))
      .subscribe({
        next: (saved) => {
          this.savedUnitsPerBox.set(saved.totalUnits);
          this.unitsPerBoxInput.set(saved.totalUnits);
          this.boxConfigMessage.set('Guardado');
        },
        error: (err) => {
          console.error(err);
          this.bulkStockError.set(err?.error?.message || 'No se pudo guardar las unidades por box.');
        },
      });
  }

  distributeFromBox(): void {
    const preview = this.boxDistributionPreview();
    if (!preview) return;

    const list = this.sortedVariants();
    const next: Record<number, number> = {};
    list.forEach((v, idx) => {
      const add = preview.base + (idx < preview.remainder ? 1 : 0);
      next[v.id] = v.stock + add;
    });
    this.bulkStockValues.set(next);
  }

  confirmBulkStock(): void {
    const targets = this.bulkEditChanges();
    if (targets.length === 0) return;

    this.isSavingBulkStock.set(true);
    this.bulkStockError.set('');

    const saveBox$ = this.boxConfigDirty()
      ? this.boxPresentationService
          .savePresentation(this.productId, this.unitsPerBoxInput()!, 'MIXED_TONES')
          .pipe(catchError(() => of(null)))
      : of(null);

    const updates$ = targets.map(({ variant, nextStock }) =>
      this.variantService.update(variant.id, {
        toneName: variant.toneName,
        toneCode: variant.toneCode,
        cost: variant.cost,
        price: variant.price,
        stock: Math.max(0, nextStock),
        position: variant.position,
        active: variant.active,
        productId: this.productId,
      })
    );

    forkJoin([saveBox$, forkJoin(updates$)])
      .pipe(finalize(() => this.isSavingBulkStock.set(false)))
      .subscribe({
        next: ([savedBox, updatedVariants]) => {
          if (savedBox) {
            this.savedUnitsPerBox.set(savedBox.totalUnits);
          }
          const updatedMap = new Map(updatedVariants.map((u) => [u.id, u]));
          this.variants.update((list) => list.map((v) => updatedMap.get(v.id) ?? v));
          this.showBulkStockModal.set(false);
          this.variantsChanged.emit();
        },
        error: (err) => {
          console.error(err);
          this.bulkStockError.set(err?.error?.message || 'No se pudieron actualizar las unidades.');
        },
      });
  }

  // ── Eliminar ─────────────────────────────────────────────────────
  openDeleteConfirm(variant: VariantResponse): void {
    this.deleteError.set('');
    this.variantToDelete.set(variant);
  }

  cancelDelete(): void {
    this.deleteError.set('');
    this.variantToDelete.set(null);
  }

  deleteVariant(): void {
    const variant = this.variantToDelete();
    if (!variant) return;

    this.isDeleting.set(true);
    this.deleteError.set('');

    this.variantService
      .delete(variant.id)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => {
          this.variants.update((list) => list.filter((v) => v.id !== variant.id));
          this.variantToDelete.set(null);
          this.variantsChanged.emit();
        },
        error: (err) => {
          console.error(err);
          this.deleteError.set(err?.error?.message || 'No se pudo eliminar la variante.');
        },
      });
  }

  // ── Modal creación ───────────────────────────────────────────────
  openModal(): void {
    const existing = this.sortedVariants();
    const ref = existing[0];
    const maxPos = existing.reduce((max, v) => Math.max(max, v.position ?? 0), 0);
    this.createForm.set({
      toneName: '',
      toneCode: '#ff8da1',
      cost: ref?.cost ?? 0,
      price: ref?.price ?? 0,
      stock: 0,
      position: maxPos + 1,
      active: true,
      productId: this.productId,
    });
    this.createError.set('');
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
  }

  saveVariant(): void {
    const form = this.createForm();
    const toneName = form.toneName.trim();
    if (!toneName) {
      this.createError.set('Ingresa el nombre del tono.');
      return;
    }

    this.isCreating.set(true);
    this.createError.set('');
    this.variantService
      .create({
        ...form,
        toneName,
        toneCode: form.toneCode.trim() || '#ff8da1',
        stock: Math.max(0, Math.floor(Number(form.stock) || 0)),
        productId: this.productId,
      })
      .pipe(finalize(() => this.isCreating.set(false)))
      .subscribe({
        next: (res) => {
          this.variants.update((list) => [...list, res]);
          this.closeModal();
          this.variantsChanged.emit();
        },
        error: (err) => {
          console.error(err);
          this.createError.set(err?.error?.message || 'No se pudo crear la variante. Intenta nuevamente.');
        },
      });
  }

  patchForm(patch: Partial<VariantRequest>): void {
    this.createForm.update((v) => ({ ...v, ...patch }));
  }
}
