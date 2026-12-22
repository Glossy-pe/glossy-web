import { ChangeDetectionStrategy, Component, Input, OnInit, output, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { VariantService } from '../../services/variant.service';
import { VariantResponse } from '../../models/variant-response';
import { VariantRequest } from '../../models/variant.request';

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

  // ── Modo reorganizar ─────────────────────────────────────────────
  reorderMode = signal(false);
  reorderDraft = signal<VariantResponse[]>([]);
  isSavingOrder = signal(false);
  reorderError = signal('');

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

  displayedVariants = computed(() =>
    this.reorderMode() ? this.reorderDraft() : this.sortedVariants()
  );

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

  // ── Reorganizar ──────────────────────────────────────────────────
  startReorder(): void {
    this.reorderError.set('');
    this.reorderDraft.set([...this.sortedVariants()]);
    this.reorderMode.set(true);
  }

  cancelReorder(): void {
    this.reorderError.set('');
    this.reorderMode.set(false);
    this.reorderDraft.set([]);
  }

  moveVariant(index: number, delta: -1 | 1): void {
    const list = [...this.reorderDraft()];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.reorderDraft.set(list);
  }

  saveOrder(): void {
    const ordered = this.reorderDraft();
    const updates = ordered
      .map((variant, idx) => ({ variant, newPos: idx + 1 }))
      .filter(({ variant, newPos }) => variant.position !== newPos);

    if (updates.length === 0) {
      this.reorderMode.set(false);
      return;
    }

    this.isSavingOrder.set(true);
    this.reorderError.set('');

    const requests = updates.map(({ variant, newPos }) =>
      this.variantService.update(variant.id, {
        toneName: variant.toneName,
        toneCode: variant.toneCode,
        cost: variant.cost,
        price: variant.price,
        stock: variant.stock,
        position: newPos,
        active: variant.active,
        productId: this.productId,
      })
    );

    (requests.length ? forkJoin(requests) : of([]))
      .pipe(finalize(() => this.isSavingOrder.set(false)))
      .subscribe({
        next: () => {
          const updatedList = ordered.map((v, idx) => ({ ...v, position: idx + 1 }));
          this.variants.set(updatedList);
          this.reorderMode.set(false);
          this.reorderDraft.set([]);
          this.variantsChanged.emit();
        },
        error: (err) => {
          console.error(err);
          this.reorderError.set(err?.error?.message || 'No se pudo guardar el nuevo orden.');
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
        stock: 0,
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
