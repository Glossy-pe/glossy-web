import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize } from 'rxjs/operators';
import { OrderService } from '../../../orders/services/order.service';
import { OrderResponseFull } from '../../../orders/models/order-response-full.model';
import { OrderStatusResponse } from '../../../orders/models/order-status-response.model';
import { PageResponse } from '../../../../../shared/models/page-response.model';

type QuickFilter = 'all' | 'unpacked' | 'unpaid';

export interface VariantOrderRow {
  order: OrderResponseFull;
  quantity: number;
  packedQty: number;
  packState: 'packed' | 'partial' | 'pending';
  owedAmount: number;
  paidAmount: number;
  payState: 'paid' | 'partial' | 'unpaid';
}

@Component({
  selector: 'app-variant-orders',
  imports: [CommonModule, RouterLink],
  templateUrl: './variant-orders.html',
  styleUrl: './variant-orders.scss',
})
export class VariantOrders {
  private readonly orderService = inject(OrderService);
  private readonly searchSubject = new Subject<string>();

  variantId = input.required<number>();
  toneName = input<string>('');

  readonly pageSize = 20;

  page = signal<PageResponse<OrderResponseFull> | null>(null);
  statuses = signal<OrderStatusResponse[]>([]);
  isLoading = signal(false);
  hasError = signal(false);

  currentPage = signal(0);
  search = signal('');
  selectedStatusId = signal<number | undefined>(undefined);
  quickFilter = signal<QuickFilter>('all');

  rows = computed<VariantOrderRow[]>(() => {
    const vid = this.variantId();
    const orders = this.page()?.content ?? [];
    return orders.map((order) => {
      const items = order.items.filter((i) => i.productVariantId === vid);
      const quantity = items.reduce((s, i) => s + (i.quantity ?? 1), 0);
      const packedQty = items
        .filter((i) => i.isPacked === true)
        .reduce((s, i) => s + (i.quantity ?? 1), 0);
      const owedAmount = items.reduce(
        (s, i) => s + (i.definedPrice ?? i.price ?? 0) * (i.quantity ?? 1),
        0
      );
      const paidAmount = items.reduce((s, i) => s + (i.amountPaid ?? 0), 0);

      const packState: VariantOrderRow['packState'] =
        quantity > 0 && packedQty >= quantity
          ? 'packed'
          : packedQty > 0
            ? 'partial'
            : 'pending';

      const payState: VariantOrderRow['payState'] =
        owedAmount > 0 && paidAmount >= owedAmount
          ? 'paid'
          : paidAmount > 0
            ? 'partial'
            : 'unpaid';

      return { order, quantity, packedQty, packState, owedAmount, paidAmount, payState };
    });
  });

  visibleRows = computed(() => {
    const f = this.quickFilter();
    const all = this.rows();
    if (f === 'unpacked') return all.filter((r) => r.packState !== 'packed');
    if (f === 'unpaid') return all.filter((r) => r.payState !== 'paid');
    return all;
  });

  summary = computed(() => {
    const list = this.visibleRows();
    const totalUnits = list.reduce((s, r) => s + r.quantity, 0);
    const packedUnits = list.reduce((s, r) => s + r.packedQty, 0);
    const totalOwed = list.reduce((s, r) => s + r.owedAmount, 0);
    const totalPaid = list.reduce((s, r) => s + r.paidAmount, 0);
    return {
      ordersShown: list.length,
      totalUnits,
      packedUnits,
      totalOwed,
      totalPaid,
    };
  });

  constructor() {
    this.orderService
      .getStatuses()
      .pipe(takeUntilDestroyed())
      .subscribe((s) => this.statuses.set(s));

    this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((term) => {
        this.search.set(term);
        this.currentPage.set(0);
        this.loadOrders();
      });

    effect(() => {
      const vid = this.variantId();
      if (vid) {
        this.currentPage.set(0);
        this.loadOrders();
      }
    });
  }

  loadOrders(): void {
    this.isLoading.set(true);
    this.hasError.set(false);

    this.orderService
      .getAll(
        this.currentPage(),
        this.pageSize,
        this.search(),
        this.variantId(),
        this.selectedStatusId()
      )
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (res) => this.page.set(res),
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
  }

  onSearch(value: string): void {
    this.searchSubject.next(value.trim());
  }

  onStatusChange(value: string): void {
    this.selectedStatusId.set(value ? +value : undefined);
    this.currentPage.set(0);
    this.loadOrders();
  }

  prevPage(): void {
    if (this.currentPage() > 0) {
      this.currentPage.update((p) => p - 1);
      this.loadOrders();
    }
  }

  nextPage(): void {
    const p = this.page();
    if (p && !p.last) {
      this.currentPage.update((pg) => pg + 1);
      this.loadOrders();
    }
  }
}
