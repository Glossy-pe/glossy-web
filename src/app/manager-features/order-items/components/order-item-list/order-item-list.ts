import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Input,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Subject, of } from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  map,
  switchMap,
  tap,
} from 'rxjs/operators';
import { BoxPresentationService } from '../../../purchases/services/box-presentation.service';
import { SaleTemplateResponse } from '../../../purchases/models/box-presentation.model';
import { OrderItemService } from '../../services/order-item.service';
import { OrderService } from '../../../orders/services/order.service';
import { OrderResponse } from '../../../orders/models/order-response.model';
import { ManagerOrderItemResponseStructured } from '../../models/order-item-response-structured.model';
import { OrderItemRequest } from '../../models/order-item-request.model';
import { ProductService } from '../../../products/services/product.service';
import { ProductPickerItem, ProductPickerVariant } from '../../../products/models/product-picker.model';
import { BrandService } from '../../../brands/services/brand.service';
import { BrandResponse } from '../../../brands/models/brand.model';
import { CategoryService } from '../../../category/services/category.service';
import { CategoryResponse } from '../../../category/models/category-response.model';
import { OrderItemKitPicker, PickedKitItem } from '../../../kits/components/order-item-kit-picker/order-item-kit-picker';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import { IMAGE_SIZES } from '../../../../../shared/utils/image-url';

interface ItemSnapshot {
  productVariantId: number;
  amountPaid: number | null;
  definedPrice: number | null;
  isPacked: boolean;
}

interface EditableManagerOrderItem extends ManagerOrderItemResponseStructured {
  dirty: boolean; // existente con campos modificados
  pendingDelete: boolean; // existente marcado para eliminar
  isNew: boolean; // agregado localmente, aún no existe en el backend
  _snapshot: ItemSnapshot;
}

type ItemStatus = 'new' | 'deleted' | 'modified' | null;
type FlagKey = 'isPacked' | 'paid';
type ItemFilter = 'all' | 'unpaid' | 'unpacked';

@Component({
  selector: 'app-order-item-list',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, OrderItemKitPicker, CfImagePipe],
  templateUrl: './order-item-list.html',
  styleUrl: './order-item-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderItemList implements OnChanges {
  private readonly orderItemService = inject(OrderItemService);
  private readonly orderService = inject(OrderService);
  private readonly productService = inject(ProductService);
  private readonly brandService = inject(BrandService);
  private readonly categoryService = inject(CategoryService);
  private readonly destroyRef = inject(DestroyRef);

  @Input({ required: true }) orderItems!: ManagerOrderItemResponseStructured[];
  @Input({ required: true }) orderId!: number;
  @Input() currentCustomerId: number | null = null;
  @Input() currentCustomerName = '';
  @Input() isQuoted = false;

  // ── Pago general ─────────────────────────────────────────────────
  readonly paymentInput = signal<number | null>(null);
  readonly paymentLeftover = signal<number | null>(null);
  readonly paymentOpen = signal(false);
private readonly boxService = inject(BoxPresentationService);
  readonly thumbWidth = IMAGE_SIZES.thumb;
  readonly miniWidth = IMAGE_SIZES.mini;
readonly templates = signal<SaleTemplateResponse[]>([]);
readonly loadingTemplates = signal(false);
  readonly failedImages = signal<ReadonlySet<string>>(new Set());
  readonly variantsByProductId = signal<Record<number, ProductPickerVariant[]>>({});
  readonly loadingVariantProductIds = signal<ReadonlySet<number>>(new Set());
  private readonly templatesCache = new Map<number, SaleTemplateResponse[]>();
  private brandsLoaded = false;
  private categoriesLoaded = false;
  private variantBatchVersion = 0;

  /** Deuda pendiente de los items activos. */
  readonly pendingDebt = computed(() =>
    this.items()
      .filter((i) => !i.pendingDelete)
      .reduce((sum, i) => sum + Math.max(this.totalOwed(i) - (i.amountPaid ?? 0), 0), 0),
  );

  /** Se emite tras guardar (o fallar a medias) para que el padre recargue la orden. */
  readonly changed = output<void>();

  /** Interruptores por item (chips) y globales (botones superiores). */
  readonly flags: { key: FlagKey; label: string; bulkOn: string; bulkOff: string }[] = [
    { key: 'isPacked', label: 'Pack', bulkOn: 'Empacar todo', bulkOff: 'Quitar empacados' },
    { key: 'paid', label: 'Pago', bulkOn: 'Pagar todo', bulkOff: 'Quitar pagos' },
  ];

  // ── Mover items a otra orden ─────────────────────────────────────
  readonly moveMode = signal(false);
  readonly selectedForMove = signal<ReadonlySet<number>>(new Set());
  readonly showMoveModal = signal(false);
  readonly moveItemIds = signal<number[]>([]);
  readonly targetOrderQuery = signal('');
  readonly targetOrders = signal<OrderResponse[]>([]);
  readonly searchingOrders = signal(false);
  readonly selectedTargetOrder = signal<OrderResponse | null>(null);
  readonly isMoving = signal(false);
  readonly moveError = signal<string | null>(null);
  readonly moveSuccess = signal<{ count: number; targetOrder: OrderResponse } | null>(null);
  private readonly targetOrderSearch$ = new Subject<string>();

  readonly moveItemsPreview = computed(() => {
    const ids = new Set(this.moveItemIds());
    return this.items().filter((i) => !i.isNew && ids.has(i.id));
  });

  // ── Lista / edición ──────────────────────────────────────────────
  readonly items = signal<EditableManagerOrderItem[]>([]);
  readonly editMode = signal(false);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly summary = computed(() => {
    const list = this.items();
    return {
      added: list.filter((i) => i.isNew).length,
      removed: list.filter((i) => i.pendingDelete && !i.isNew).length,
      modified: list.filter((i) => i.dirty && !i.pendingDelete && !i.isNew).length,
    };
  });
  readonly hasChanges = computed(() => {
    const s = this.summary();
    return s.added + s.removed + s.modified > 0;
  });

  // ── Filtro y orden ───────────────────────────────────────────────
  readonly filter = signal<ItemFilter>('all');
  readonly filterOptions: { key: ItemFilter; label: string }[] = [
    { key: 'all', label: 'Todos' },
    { key: 'unpaid', label: 'Sin pagar' },
    { key: 'unpacked', label: 'Sin empacar' },
  ];

  private productKey(item: ManagerOrderItemResponseStructured): number {
    return item.productId ?? item.productVariantId ?? 0;
  }

  /** Nuevos (locales) primero, el más reciente arriba; luego los guardados por productId. */
  readonly orderedItems = computed(() => {
    const list = this.items();
    const added = list.filter((i) => i.isNew).reverse();
    const saved = list
      .filter((i) => !i.isNew)
      .sort((a, b) => this.productKey(a) - this.productKey(b) || a.id - b.id);
    return [...added, ...saved];
  });

  isUnpaid(item: ManagerOrderItemResponseStructured): boolean {
    return this.totalOwed(item) > 0 && !this.isFullyPaid(item);
  }

  readonly visibleItems = computed(() => {
    const f = this.filter();
    return this.orderedItems().filter((i) => {
      if (f === 'all') return true;
      return f === 'unpaid' ? this.isUnpaid(i) : !i.isPacked;
    });
  });

  readonly counts = computed(() => {
    const active = this.items().filter((i) => !i.pendingDelete);
    return {
      all: active.length,
      unpaid: active.filter((i) => this.isUnpaid(i)).length,
      unpacked: active.filter((i) => !i.isPacked).length,
    };
  });

  onImageError(url: string): void {
    this.failedImages.update((s) => new Set(s).add(url));
  }

  imageOf(item: ManagerOrderItemResponseStructured): string | null {
    const withImages = item as { images?: { url: string; type?: string }[] };
    const first = withImages.images?.find((i) => i.type !== 'video') ?? withImages.images?.[0];
    return first?.url ?? item.image ?? null;
  }

  /** Ids temporales (negativos) para items nuevos. */
  private nextTempId = -1;

  // ── Buscador / agregar ───────────────────────────────────────────
  readonly pickerMode = signal<'product' | 'kit'>('product');
  readonly query = signal('');
  readonly brands = signal<BrandResponse[]>([]);
  readonly selectedBrandId = signal<number | undefined>(undefined);
  readonly categories = signal<CategoryResponse[]>([]);
  readonly selectedCategoryId = signal<number | undefined>(undefined);
  readonly results = signal<ProductPickerItem[]>([]);
  readonly selectedProduct = signal<ProductPickerItem | null>(null);
  readonly selectedVariant = signal<ProductPickerVariant | null>(null);
  readonly isSearching = signal(false);
  readonly searchError = signal(false);
  readonly refreshingProductStock = signal(false);
  private readonly pickerRefreshTick = signal(0);

  readonly isShowingRecent = computed(() => !this.query().trim());

  readonly sortedVariants = computed(() =>
    [...(this.selectedProduct()?.variants ?? [])].sort((a, b) => a.position - b.position),
  );

  constructor() {
    toObservable(
      computed(() => ({
        open: this.editMode(),
        q: this.query().trim(),
        brandId: this.selectedBrandId(),
        categoryId: this.selectedCategoryId(),
        tick: this.pickerRefreshTick(),
      })),
    )
      .pipe(
        debounceTime(250),
        distinctUntilChanged(
          (a, b) =>
            a.open === b.open &&
            a.q === b.q &&
            a.brandId === b.brandId &&
            a.categoryId === b.categoryId &&
            a.tick === b.tick,
        ),
        switchMap(({ open, q, brandId, categoryId }) => {
          if (!open) return of<ProductPickerItem[]>([]);

          this.isSearching.set(true);
          this.searchError.set(false);

          return this.productService.searchForPicker(q || undefined, brandId, categoryId, q ? 20 : 8).pipe(
            catchError(() => {
              this.searchError.set(true);
              return of<ProductPickerItem[]>([]);
            }),
            finalize(() => this.isSearching.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((r) => {
        this.results.set(r);
        const currentSelected = this.selectedProduct();
        if (currentSelected) {
          const updatedProduct = r.find((p) => p.id === currentSelected.id);
          if (updatedProduct) {
            this.selectedProduct.set(updatedProduct);
            const currentVariant = this.selectedVariant();
            if (currentVariant) {
              const updatedVariant = updatedProduct.variants.find((v) => v.id === currentVariant.id) ?? null;
              this.selectedVariant.set(
                updatedVariant && (this.isQuoted || updatedVariant.stock > 0) ? updatedVariant : null,
              );
            }
          }
        }
      });

    this.targetOrderSearch$
      .pipe(
        debounceTime(200),
        tap(() => this.searchingOrders.set(true)),
        switchMap((q) =>
          this.orderService
            .search(q, this.orderId, 15, this.currentCustomerId, this.currentCustomerName)
            .pipe(
              catchError(() => of([] as OrderResponse[])),
              finalize(() => this.searchingOrders.set(false)),
            ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((orders) => this.targetOrders.set(orders));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['orderItems']) {
      this.syncItems();
      if (this.editMode()) {
        this.loadVariantsForItems();
      }
    }
  }

  /**
   * Toma los datos frescos del padre, pero conserva lo que el usuario
   * tiene en preparación (modificados, por eliminar y nuevos).
   */
  private syncItems(): void {
    const current = this.items();
    const staged = new Map(
      current.filter((i) => !i.isNew && (i.dirty || i.pendingDelete)).map((i) => [i.id, i]),
    );
    const fresh = this.orderItems.map((i) => staged.get(i.id) ?? this.toEditable(i));
    const added = current.filter((i) => i.isNew);
    this.items.set([...fresh, ...added]);
  }

  private snapshotOf(item: ManagerOrderItemResponseStructured): ItemSnapshot {
    return {
      productVariantId: item.productVariantId,
      amountPaid: item.amountPaid,
      definedPrice: item.definedPrice,
      isPacked: item.isPacked,
    };
  }

  private toEditable(item: ManagerOrderItemResponseStructured): EditableManagerOrderItem {
    return {
      ...item,
      dirty: false,
      pendingDelete: false,
      isNew: false,
      _snapshot: this.snapshotOf(item),
    };
  }

  // ── Estado visual ────────────────────────────────────────────────
  statusOf(item: EditableManagerOrderItem): ItemStatus {
    if (item.isNew) return 'new';
    if (item.pendingDelete) return 'deleted';
    if (item.dirty) return 'modified';
    return null;
  }

  cardClass(item: EditableManagerOrderItem): string {
    switch (this.statusOf(item)) {
      case 'new':
        return 'ring-2 ring-emerald-400';
      case 'deleted':
        return 'ring-2 ring-red-400 opacity-60';
      case 'modified':
        return 'ring-2 ring-amber-400';
      default:
        return '';
    }
  }

  fieldChanged(item: EditableManagerOrderItem, field: keyof ItemSnapshot): boolean {
    return !item.isNew && item[field] !== item._snapshot[field];
  }

  flagChanged(item: EditableManagerOrderItem, key: FlagKey): boolean {
    return this.fieldChanged(item, key === 'paid' ? 'amountPaid' : key);
  }

  // ── Cálculos ─────────────────────────────────────────────────────
  totalOwed(item: ManagerOrderItemResponseStructured): number {
    return item.definedPrice ?? item.price ?? 0;
  }

  hasDiscount(item: ManagerOrderItemResponseStructured): boolean {
    return item.definedPrice != null && item.price != null && item.definedPrice < item.price;
  }

  paidRatio(item: ManagerOrderItemResponseStructured): number {
    const total = this.totalOwed(item);
    if (!total) return 0;
    return Math.min((item.amountPaid ?? 0) / total, 1);
  }

  isFullyPaid(item: ManagerOrderItemResponseStructured): boolean {
    const total = this.totalOwed(item);
    return total > 0 && (item.amountPaid ?? 0) >= total;
  }

  // ── Modo edición ─────────────────────────────────────────────────
  startEditMode(): void {
    this.cancelMoveMode();
    this.editMode.set(true);
    this.ensureBrandsLoaded();
    this.ensureCategoriesLoaded();
    this.loadVariantsForItems();
  }

  private ensureBrandsLoaded(): void {
    if (this.brandsLoaded) return;
    this.brandsLoaded = true;
    this.brandService
      .getAll()
      .pipe(catchError(() => of([] as BrandResponse[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((b) => this.brands.set(b));
  }

  private ensureCategoriesLoaded(): void {
    if (this.categoriesLoaded) return;
    this.categoriesLoaded = true;
    this.categoryService
      .getAll()
      .pipe(catchError(() => of([] as CategoryResponse[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((c) => this.categories.set(c));
  }

  // ── Mover items a otra orden ─────────────────────────────────────
  startMoveMode(): void {
    this.moveMode.set(true);
    this.selectedForMove.set(new Set());
    this.moveSuccess.set(null);
  }

  cancelMoveMode(): void {
    this.moveMode.set(false);
    this.selectedForMove.set(new Set());
  }

  isSelectedForMove(itemId: number): boolean {
    return this.selectedForMove().has(itemId);
  }

  toggleSelectForMove(item: EditableManagerOrderItem): void {
    if (item.isNew) return;
    this.selectedForMove.update((set) => {
      const next = new Set(set);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  selectAllForMove(): void {
    const visibleSaved = this.visibleItems().filter((i) => !i.isNew);
    const allSelected =
      visibleSaved.length > 0 && visibleSaved.every((i) => this.selectedForMove().has(i.id));
    if (allSelected) {
      this.selectedForMove.set(new Set());
    } else {
      this.selectedForMove.set(new Set(visibleSaved.map((i) => i.id)));
    }
  }

  openMoveModalForSingle(item: EditableManagerOrderItem): void {
    if (item.isNew) return;
    this.openMoveModal([item.id]);
  }

  openMoveModalForSelected(): void {
    const ids = Array.from(this.selectedForMove());
    if (ids.length === 0) return;
    this.openMoveModal(ids);
  }

  private openMoveModal(ids: number[]): void {
    this.moveItemIds.set(ids);
    this.selectedTargetOrder.set(null);
    this.targetOrderQuery.set('');
    this.moveError.set(null);
    this.showMoveModal.set(true);
    this.targetOrderSearch$.next('');
  }

  closeMoveModal(): void {
    this.showMoveModal.set(false);
    this.selectedTargetOrder.set(null);
    this.moveError.set(null);
  }

  onTargetOrderQueryChange(value: string): void {
    this.targetOrderQuery.set(value);
    this.targetOrderSearch$.next(value);
  }

  isSameCustomer(order: OrderResponse): boolean {
    if (this.currentCustomerId != null && order.customerId != null) {
      return this.currentCustomerId === order.customerId;
    }
    if (!this.currentCustomerName?.trim() || !order.customerName?.trim()) return false;
    return this.currentCustomerName.trim().toLowerCase() === order.customerName.trim().toLowerCase();
  }

  isNameMatch(order: OrderResponse): boolean {
    if (this.isSameCustomer(order)) return false;
    const current = this.currentCustomerName?.trim().toLowerCase().replace(/\s+/g, '');
    if (!current || current.length < 3) return false;
    const otherName = (order.customerName ?? '').toLowerCase().replace(/\s+/g, '');
    const otherAlias = (order.customerAlias ?? '').toLowerCase().replace(/\s+/g, '');
    return otherName.includes(current) || otherAlias.includes(current);
  }

  confirmMoveItems(): void {
    const target = this.selectedTargetOrder();
    const ids = this.moveItemIds();
    if (!target || ids.length === 0) return;

    this.isMoving.set(true);
    this.moveError.set(null);

    this.orderItemService
      .moveItems(ids, target.id)
      .pipe(finalize(() => this.isMoving.set(false)))
      .subscribe({
        next: () => {
          const movedSet = new Set(ids);
          this.items.update((list) => list.filter((i) => !movedSet.has(i.id)));
          this.showMoveModal.set(false);
          this.cancelMoveMode();
          this.moveSuccess.set({ count: ids.length, targetOrder: target });
          this.changed.emit();
        },
        error: (err) => {
          console.error(err);
          this.moveError.set('No se pudieron mover los items. Intenta nuevamente.');
        },
      });
  }

  /** Descarta todo lo pendiente y vuelve a los datos del padre. */
  cancelEditMode(): void {
    this.items.set(this.orderItems.map((i) => this.toEditable(i)));
    this.exitEditMode();
  }

  private exitEditMode(): void {
    this.editMode.set(false);
    this.saveError.set(null);
    this.paymentOpen.set(false);
    this.paymentInput.set(null);
    this.paymentLeftover.set(null);
    this.resetPicker();
  }

  // ── Edición de campos ───────────────────────────────────────────
  private differsFromSnapshot(item: EditableManagerOrderItem): boolean {
    const s = item._snapshot;
    return (
      item.productVariantId !== s.productVariantId ||
      item.amountPaid !== s.amountPaid ||
      item.definedPrice !== s.definedPrice ||
      item.isPacked !== s.isPacked
    );
  }

  variantsForItem(item: EditableManagerOrderItem): ProductPickerVariant[] {
    const variants = item.productId ? this.variantsByProductId()[item.productId] ?? [] : [];
    return variants.filter(variant => variant.active || variant.id === item.productVariantId);
  }

  isLoadingVariantsForItem(item: EditableManagerOrderItem): boolean {
    return item.productId != null && this.loadingVariantProductIds().has(item.productId);
  }

  changeItemVariant(item: EditableManagerOrderItem, variantId: number): void {
    const variant = this.variantsForItem(item).find(option => option.id === Number(variantId));
    if (!variant || variant.id === item.productVariantId) return;
    if (!this.isQuoted && variant.stock < item.quantity) return;

    item.productVariantId = variant.id;
    item.toneName = variant.toneName;
    item.price = variant.price;
    const total = this.totalOwed(item);
    if ((item.amountPaid ?? 0) > total) item.amountPaid = total;
    if (!item.isNew) item.dirty = this.differsFromSnapshot(item);
    this.items.update(list => [...list]);
  }

  private loadVariantsForItems(forceRefresh = false): void {
    const productIds = [...new Set(this.items().map(item => item.productId).filter((id): id is number => !!id))];
    if (productIds.length === 0) return;

    const currentMap = this.variantsByProductId();
    const loadingSet = this.loadingVariantProductIds();
    const targetIds = forceRefresh
      ? productIds
      : productIds.filter(id => !currentMap[id] && !loadingSet.has(id));

    if (targetIds.length === 0) return;

    if (forceRefresh) {
      this.variantsByProductId.update(current => {
        const next = { ...current };
        for (const id of targetIds) delete next[id];
        return next;
      });
    }

    const version = ++this.variantBatchVersion;
    this.loadingVariantProductIds.update(current => {
      const next = new Set(current);
      for (const id of targetIds) next.add(id);
      return next;
    });

    this.productService.getVariantsBatch(targetIds)
      .pipe(
        catchError(() => of({} as Record<number, ProductPickerVariant[]>)),
        finalize(() => {
          this.loadingVariantProductIds.update(current => {
            const next = new Set(current);
            for (const id of targetIds) next.delete(id);
            return next;
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(grouped => {
        if (this.variantBatchVersion !== version) return;
        this.variantsByProductId.update(current => {
          const next = { ...current };
          for (const id of targetIds) {
            next[id] = grouped[id] ?? [];
          }
          return next;
        });
      });
  }

  onFieldChange(item: EditableManagerOrderItem): void {
    if (!item.isNew) item.dirty = this.differsFromSnapshot(item);
    this.items.update((list) => [...list]);
  }

  onDefinedPriceChange(item: EditableManagerOrderItem): void {
    let value = item.definedPrice;
    if (value != null && value < 0) value = 0;
    item.definedPrice = value;

    const total = this.totalOwed(item);
    if ((item.amountPaid ?? 0) > total) {
      item.amountPaid = total;
    }

    this.onFieldChange(item);
  }

  onAmountPaidChange(item: EditableManagerOrderItem): void {
    const total = this.totalOwed(item);
    let value = item.amountPaid ?? 0;
    if (value < 0) value = 0;
    if (value > total) value = total;
    item.amountPaid = value;
    this.onFieldChange(item);
  }

  onPaymentInput(value: string): void {
    const n = value === '' ? null : Number(value);
    this.paymentInput.set(n != null && !Number.isNaN(n) && n > 0 ? n : null);
    this.paymentLeftover.set(null);
  }

  /** Reparte el pago general entre los items: primero los parciales, luego los impagos. */
  applyGeneralPayment(): void {
    const amount = this.paymentInput();
    if (!amount) return;

    // Trabajamos en céntimos para evitar errores de decimales.
    let remaining = Math.round(amount * 100);

    const candidates = this.items().filter((i) => !i.pendingDelete);
    const partial = candidates.filter((i) => (i.amountPaid ?? 0) > 0);
    const unpaid = candidates.filter((i) => (i.amountPaid ?? 0) <= 0);

    for (const item of [...partial, ...unpaid]) {
      if (remaining <= 0) break;

      const owed = Math.round(this.totalOwed(item) * 100);
      const paid = Math.round((item.amountPaid ?? 0) * 100);
      const balance = owed - paid;
      if (balance <= 0) continue;

      const applied = Math.min(balance, remaining);
      item.amountPaid = (paid + applied) / 100;
      remaining -= applied;

      if (!item.isNew) item.dirty = this.differsFromSnapshot(item);
    }

    this.paymentLeftover.set(remaining > 0 ? remaining / 100 : null);
    this.paymentInput.set(null);
    this.items.update((list) => [...list]);
  }

  // ── Interruptores (por item y globales) ──────────────────────────
  flagOn(item: EditableManagerOrderItem, key: FlagKey): boolean {
    return key === 'paid' ? this.isFullyPaid(item) : item[key];
  }

  private applyFlag(item: EditableManagerOrderItem, key: FlagKey, on: boolean): void {
    if (key === 'paid') {
      // Encendido: completa el monto. Apagado: lo deja en 0.
      item.amountPaid = on ? this.totalOwed(item) : 0;
    } else {
      item[key] = on;
    }
    if (!item.isNew) item.dirty = this.differsFromSnapshot(item);
  }

  toggleFlag(item: EditableManagerOrderItem, key: FlagKey): void {
    if (!this.editMode() || item.pendingDelete) return;
    this.applyFlag(item, key, !this.flagOn(item, key));
    this.items.update((list) => [...list]);
  }

  togglePayment(): void {
    this.paymentOpen.update((v) => !v);
  }

  /** ¿Todos los items activos (no marcados para eliminar) tienen este interruptor encendido? */
  allOn(key: FlagKey): boolean {
    const active = this.items().filter((i) => !i.pendingDelete);
    return active.length > 0 && active.every((i) => this.flagOn(i, key));
  }

  /** Si no están todos encendidos, enciende todos; si ya lo están, apaga todos. */
  toggleAll(key: FlagKey): void {
    const active = this.items().filter((i) => !i.pendingDelete);
    if (active.length === 0) return;
    const target = !active.every((i) => this.flagOn(i, key));
    active.forEach((i) => this.applyFlag(i, key, target));
    this.items.update((list) => [...list]);
  }

  // ── Eliminar / deshacer ──────────────────────────────────────────
  /** Items nuevos se quitan de la lista; los existentes se marcan (o desmarcan) para eliminar. */
  toggleDelete(item: EditableManagerOrderItem): void {
    if (item.isNew) {
      this.items.update((list) => list.filter((i) => i !== item));
      return;
    }
    item.pendingDelete = !item.pendingDelete;
    this.items.update((list) => [...list]);
  }

  // ── Buscador / agregar (solo local) ──────────────────────────────
  onQueryChange(value: string): void {
    this.query.set(value);
    this.selectedProduct.set(null);
    this.selectedVariant.set(null);
    this.templates.set([]);
  }

  onBrandFilterChange(value: string): void {
    this.selectedBrandId.set(value === '' ? undefined : Number(value));
    this.selectedProduct.set(null);
    this.selectedVariant.set(null);
    this.templates.set([]);
  }

  onCategoryFilterChange(value: string): void {
    this.selectedCategoryId.set(value === '' ? undefined : Number(value));
    this.selectedProduct.set(null);
    this.selectedVariant.set(null);
    this.templates.set([]);
  }

  matchingVariants(product: ProductPickerItem): ProductPickerVariant[] {
    const q = this.query().trim().toLowerCase();
    if (!q) return [];
    return (product.variants ?? []).filter((v) =>
      (v.toneName ?? '').toLowerCase().includes(q),
    );
  }

  isVariantMatchingQuery(variant: ProductPickerVariant): boolean {
    const q = this.query().trim().toLowerCase();
    if (!q) return false;
    return (variant.toneName ?? '').toLowerCase().includes(q);
  }

  quickAddVariant(product: ProductPickerItem, variant: ProductPickerVariant, event: Event): void {
    event.stopPropagation();
    if (!this.isQuoted && variant.stock === 0) return;
    this.selectedProduct.set(product);
    this.selectedVariant.set(variant);
    this.addItem();
  }

selectProduct(product: ProductPickerItem): void {
  const closing = this.selectedProduct()?.id === product.id;
  this.selectedProduct.set(closing ? null : product);
  this.selectedVariant.set(null);
  this.templates.set([]);
  if (!closing) this.loadTemplates(product.id);
}

refreshPickerProducts(): void {
  if (this.isSearching()) return;
  this.pickerRefreshTick.update((n) => n + 1);
  this.loadVariantsForItems(true);
}

refreshSelectedProductStock(product: ProductPickerItem, event?: Event): void {
  event?.stopPropagation();
  if (this.refreshingProductStock()) return;

  this.refreshingProductStock.set(true);
  this.productService
    .getVariantsBatch([product.id])
    .pipe(
      catchError(() => of(null as Record<number, ProductPickerVariant[]> | null)),
      finalize(() => this.refreshingProductStock.set(false)),
      takeUntilDestroyed(this.destroyRef),
    )
    .subscribe((grouped) => {
      if (!grouped) return;
      const allVariants = grouped[product.id] ?? [];
      const activeVariants = allVariants.filter((v) => v.active);

      this.variantsByProductId.update((current) => ({
        ...current,
        [product.id]: allVariants,
      }));

      this.results.update((list) =>
        list.map((p) => (p.id === product.id ? { ...p, variants: activeVariants } : p)),
      );

      if (this.selectedProduct()?.id === product.id) {
        this.selectedProduct.update((current) =>
          current ? { ...current, variants: activeVariants } : null,
        );
        const currentVariant = this.selectedVariant();
        if (currentVariant) {
          const updatedVariant = activeVariants.find((v) => v.id === currentVariant.id) ?? null;
          this.selectedVariant.set(
            updatedVariant && (this.isQuoted || updatedVariant.stock > 0) ? updatedVariant : null,
          );
        }
      }
    });
}

private loadTemplates(productId: number): void {
  const cached = this.templatesCache.get(productId);
  if (cached) {
    this.templates.set(cached);
    this.loadingTemplates.set(false);
    return;
  }

  this.loadingTemplates.set(true);
  this.boxService.getTemplates(productId).pipe(
    catchError(() => of([] as SaleTemplateResponse[])),
    finalize(() => this.loadingTemplates.set(false)),
  ).subscribe(list => {
    const active = list.filter(t => t.active);
    this.templatesCache.set(productId, active);
    if (this.selectedProduct()?.id === productId) {
      this.templates.set(active);
    }
  });
}

  selectVariant(variant: ProductPickerVariant): void {
    this.selectedVariant.update((current) => (current?.id === variant.id ? null : variant));
  }

  /** Cada producto agregado es un item independiente (sin fusionar con otros de la misma variante). */
  addItem(): void {
    const variant = this.selectedVariant();
    const product = this.selectedProduct();
    if (!variant) return;

    const draft = {
      id: this.nextTempId--,
      productVariantId: variant.id,
      productId: product?.id,
      orderId: this.orderId,
      quantity: 1, // campo deprecado: se mantiene en 1 mientras el backend lo exija
      price: variant.price,
      definedPrice: null,
      amountPaid: 0,
      isPacked: false,
      productName: product?.name ?? null,
      toneName: variant.toneName ?? null,
      image: product?.mainImageUrl ?? null,
    } as unknown as ManagerOrderItemResponseStructured;

    this.items.update((list) => [...list, { ...this.toEditable(draft), isNew: true }]);
    if (product) {
      this.variantsByProductId.update(current => ({ ...current, [product.id]: product.variants }));
    }
    this.selectedVariant.set(null);
  }

  /** Agrega los items de un kit como nuevos locales (cantidad 1, cada uno independiente). */
  addKitItems(picked: PickedKitItem[]): void {
    const drafts = picked.map((p) => {
      const draft = {
        id: this.nextTempId--,
        productVariantId: p.variantId,
        productId: p.productId,
        orderId: this.orderId,
        quantity: 1,
        price: p.price,
        definedPrice: null,
        amountPaid: 0,
        isPacked: false,
        productName: p.productName,
        toneName: p.toneName,
        image: p.image,
      } as unknown as ManagerOrderItemResponseStructured;
      return { ...this.toEditable(draft), isNew: true };
    });

    // orderedItems invierte los nuevos; se invierte aquí para que el kit se vea en su orden.
    this.items.update((list) => [...list, ...drafts.reverse()]);
    this.loadVariantsForItems();
  }

  /** ¿Hay stock suficiente de cada variante para esta plantilla? */
templateInStock(t: SaleTemplateResponse): boolean {
  const variants = this.selectedProduct()?.variants ?? [];
  return t.items.every(i =>
    (variants.find(v => v.id === i.variantId)?.stock ?? 0) >= i.quantity);
}

/** Agrega la plantilla como items nuevos: uno por unidad, con el precio de la plantilla. */
addTemplate(t: SaleTemplateResponse): void {
  const product = this.selectedProduct();
  if (!product) return;

  const drafts = t.items.flatMap(i =>
    Array.from({ length: i.quantity }, () => {
      const draft = {
        id: this.nextTempId--,
        productVariantId: i.variantId,
        productId: product.id,
        orderId: this.orderId,
        quantity: 1,
        price: i.unitPrice,          // precio normal de la variante
        definedPrice: t.unitPrice,   // precio de la plantilla
        amountPaid: 0,
        isPacked: false,
        productName: product.name,
        toneName: i.toneName,
        image: product.mainImageUrl ?? null,
      } as unknown as ManagerOrderItemResponseStructured;
      return { ...this.toEditable(draft), isNew: true };
    }));

  // orderedItems invierte los nuevos; se invierte aquí para verlos en su orden
  this.items.update(list => [...list, ...drafts.reverse()]);
  this.variantsByProductId.update(current => ({ ...current, [product.id]: product.variants }));
}

  private resetPicker(): void {
    this.pickerMode.set('product');
    this.query.set('');
    this.selectedBrandId.set(undefined);
    this.results.set([]);
    this.selectedProduct.set(null);
    this.selectedVariant.set(null);
    this.templates.set([]);
  }

  // ── Guardar todo (envío masivo transaccional) ───────────────────
  private buildRequest(item: EditableManagerOrderItem): OrderItemRequest {
    return {
      productVariantId: item.productVariantId,
      orderId: item.orderId,
      quantity: item.quantity, // deprecado: no se edita; los nuevos van con 1
      isPaid: this.isFullyPaid(item),
      isPacked: item.isPacked,
      amountPaid: item.amountPaid ?? 0,
      unitPrice: this.totalOwed(item),
    };
  }

  saveChanges(): void {
    const list = this.items();
    const toDelete = list.filter((i) => i.pendingDelete && !i.isNew);
    const toUpdate = list.filter((i) => i.dirty && !i.pendingDelete && !i.isNew);
    const toCreate = list.filter((i) => i.isNew);

    if (!toDelete.length && !toUpdate.length && !toCreate.length) return;

    this.saving.set(true);
    this.saveError.set(null);

    this.orderItemService
      .saveBatch(this.orderId, {
        deleteIds: toDelete.map((i) => i.id),
        update: toUpdate.map((i) => ({ id: i.id, ...this.buildRequest(i) })),
        create: toCreate.map((i) => this.buildRequest(i)),
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (freshItems) => {
          this.items.set(freshItems.map((i) => this.toEditable(i)));
          this.variantsByProductId.set({});
          this.exitEditMode();
          this.changed.emit();
        },
        error: (err) => {
          console.error('Error guardando cambios', err);
          const backendMsg = err?.error?.message;
          this.saveError.set(
            backendMsg
              ? `No se pudieron guardar los cambios: ${backendMsg}`
              : 'No se pudieron guardar los cambios. Ningún cambio fue aplicado; revisa e intenta de nuevo.',
          );
        },
      });
  }
}
