import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, finalize, of, switchMap, tap } from 'rxjs';
import { OrderItemService } from '../../../order-items/services/order-item.service';
import { OrderService } from '../../../orders/services/order.service';
import { OrderStatusResponse } from '../../../orders/models/order-status-response.model';
import { PageResponse } from '../../../../../shared/models/page-response.model';
import { ProductOrder } from '../../models/product-order.model';

type QuickFilter = 'all' | 'unpacked' | 'unpaid';

export interface GroupedTone {
  variantId: number;
  toneName: string;
  toneCode: string | null;
  count: number;
}

export interface ProductOrderRow {
  order: ProductOrder;
  status: OrderStatusResponse | null;
  quantity: number;
  packedQty: number;
  packState: 'packed' | 'partial' | 'pending';
  owedAmount: number;
  paidAmount: number;
  payState: 'paid' | 'partial' | 'unpaid';
  groupedTones: GroupedTone[];
}

@Component({
  selector: 'app-product-orders',
  imports: [CommonModule, RouterLink],
  templateUrl: './product-orders.html',
  styleUrl: './product-orders.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductOrders {
  private readonly orderItemService = inject(OrderItemService);
  private readonly orderService = inject(OrderService);

  readonly productId = input.required<number>();
  readonly pageSize = 15;

  readonly name = signal('');
  readonly selectedStatusId = signal<number | undefined>(undefined);
  readonly quickFilter = signal<QuickFilter>('all');
  readonly page = signal(0);
  readonly data = signal<PageResponse<ProductOrder> | null>(null);
  readonly statuses = signal<OrderStatusResponse[]>([]);
  readonly loading = signal(false);
  readonly hasError = signal(false);

  private readonly statusMap = computed(() => {
    const map = new Map<number, OrderStatusResponse>();
    for (const s of this.statuses()) map.set(s.id, s);
    return map;
  });

  readonly rows = computed<ProductOrderRow[]>(() => {
    const orders = this.data()?.content ?? [];
    const sMap = this.statusMap();

    return orders.map((order) => {
      const items = order.variants ?? [];
      const quantity = items.length;
      const packedQty = items.filter((v) => v.isPacked === true).length;
      const owedAmount = items.reduce((sum, v) => sum + (v.unitPrice ?? 0), 0);
      const paidAmount = items.reduce((sum, v) => sum + (v.amountPaid ?? 0), 0);

      const packState: ProductOrderRow['packState'] =
        quantity > 0 && packedQty >= quantity
          ? 'packed'
          : packedQty > 0
            ? 'partial'
            : 'pending';

      const payState: ProductOrderRow['payState'] =
        owedAmount > 0 && paidAmount >= owedAmount
          ? 'paid'
          : paidAmount > 0
            ? 'partial'
            : 'unpaid';

      const toneMap = new Map<number, GroupedTone>();
      for (const v of items) {
        const existing = toneMap.get(v.variantId);
        if (existing) {
          existing.count += 1;
        } else {
          toneMap.set(v.variantId, {
            variantId: v.variantId,
            toneName: v.toneName ?? '—',
            toneCode: v.toneCode,
            count: 1,
          });
        }
      }

      return {
        order,
        status: order.orderStatusId != null ? (sMap.get(order.orderStatusId) ?? null) : null,
        quantity,
        packedQty,
        packState,
        owedAmount,
        paidAmount,
        payState,
        groupedTones: Array.from(toneMap.values()),
      };
    });
  });

  readonly visibleRows = computed(() => {
    const f = this.quickFilter();
    const all = this.rows();
    if (f === 'unpacked') return all.filter((r) => r.packState !== 'packed');
    if (f === 'unpaid') return all.filter((r) => r.payState !== 'paid');
    return all;
  });

  readonly summary = computed(() => {
    const list = this.visibleRows();
    return {
      totalUnits: list.reduce((s, r) => s + r.quantity, 0),
      packedUnits: list.reduce((s, r) => s + r.packedQty, 0),
      totalOwed: list.reduce((s, r) => s + r.owedAmount, 0),
      totalPaid: list.reduce((s, r) => s + r.paidAmount, 0),
    };
  });

  private readonly reloadTrigger = signal(0);

  constructor() {
    this.orderService
      .getStatuses()
      .pipe(takeUntilDestroyed())
      .subscribe((s) => this.statuses.set(s));

    toObservable(this.name)
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.page.set(0));

    toObservable(
      computed(() => ({
        id: this.productId(),
        name: this.name().trim(),
        statusId: this.selectedStatusId(),
        page: this.page(),
        tick: this.reloadTrigger(),
      }))
    )
      .pipe(
        debounceTime(150),
        tap(() => {
          this.loading.set(true);
          this.hasError.set(false);
        }),
        switchMap((q) =>
          this.orderItemService
            .getOrdersByProduct(q.id, q.name, q.page, this.pageSize, q.statusId)
            .pipe(
              catchError(() => {
                this.hasError.set(true);
                return of(null);
              }),
              finalize(() => this.loading.set(false))
            )
        ),
        takeUntilDestroyed()
      )
      .subscribe((res) => {
        if (res) this.data.set(res);
      });
  }

  onSearch(value: string): void {
    this.name.set(value);
  }

  onStatusChange(value: string): void {
    this.selectedStatusId.set(value ? +value : undefined);
    this.page.set(0);
  }

  retry(): void {
    this.reloadTrigger.update((n) => n + 1);
  }

  go(p: number): void {
    this.page.set(p);
  }
}
