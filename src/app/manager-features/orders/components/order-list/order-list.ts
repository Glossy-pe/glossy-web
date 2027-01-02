import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Input,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { DatePipe, DecimalPipe, NgClass } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, switchMap } from 'rxjs/operators';
import { of, Subject } from 'rxjs';
import { OrderService } from '../../services/order.service';
import { PageResponse } from '../../../../../shared/models/page-response.model';
import { OrderStatusResponse } from '../../models/order-status-response.model';
import { OrderSummary } from '../../models/order-summary.model';
import { ShippingExportService } from '../../../../public-features/tracking/services/shipping-export.service';
import { ShippingIssue, SkippedOrder } from '../../../../../shared/utils/shipping-excel.util';
import { CustomerAutocomplete } from '../../../customers/components/customer-autocomplete/customer-autocomplete';
import { CustomerResponse } from '../../../customers/models/customer.model';

interface OrderSummaryView extends OrderSummary {
  daysElapsed: number;
  shippingState: 'today' | 'overdue' | 'upcoming' | null;
}

@Component({
  selector: 'app-order-list',
  imports: [DatePipe, DecimalPipe, NgClass, RouterLink, CustomerAutocomplete],
  templateUrl: './order-list.html',
  styleUrl: './order-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderList implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly shippingExport = inject(ShippingExportService);

  exportSkipped = signal<SkippedOrder[]>([]);
  private searchSubject = new Subject<string>();
  private loadRequest$ = new Subject<void>();
  @ViewChild('statusSelect') statusSelect!: ElementRef<HTMLSelectElement>;

  isExporting = signal(false);
  exportIssues = signal<ShippingIssue[]>([]);
  exportError = signal('');

  search = signal('');
  page = signal<PageResponse<OrderSummaryView> | null>(null);
  isLoading = signal(false);
  hasError = signal(false);
  isCreating = signal(false);
  currentPage = signal(0);
  readonly pageSize = 10;
  showCreateConfirm = signal(false);
  showExportConfirm = signal(false);
  newCustomerName = signal('');
  selectedCustomerForCreate = signal<CustomerResponse | null>(null);
  createAsQuote = signal(false);

  statuses = signal<OrderStatusResponse[]>([]);
  selectedStatusId = signal<number | undefined>(2);

  isPaid = signal<boolean | undefined>(undefined);
  isPacked = signal<boolean | undefined>(undefined);

  @Input() variantId: number | undefined;

  private isRestoringFromUrl = false;

  constructor(
    private orderService: OrderService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.loadStatuses();

    this.loadRequest$
      .pipe(
        switchMap(() => {
          this.isLoading.set(true);
          this.hasError.set(false);
          return this.orderService
            .getSummaries(
              this.currentPage(),
              this.pageSize,
              this.search(),
              this.variantId,
              this.selectedStatusId(),
              this.isPaid(),
              this.isPacked()
            )
            .pipe(
              map((p) => ({
                ok: true as const,
                page: {
                  ...p,
                  content: p.content.map((order) => ({
                    ...order,
                    daysElapsed: this.computeDaysElapsed(order.createdAt),
                    shippingState: this.computeShippingState(order.scheduledSendAt),
                  })),
                } as PageResponse<OrderSummaryView>,
              })),
              catchError((err) => {
                console.error(err);
                return of({ ok: false as const, page: null });
              }),
              finalize(() => this.isLoading.set(false))
            );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ ok, page }) => {
        if (ok && page) {
          this.page.set(page);
        } else {
          this.hasError.set(true);
        }
      });

    this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.search.set(value);
        this.currentPage.set(0);
        this.syncUrlAndLoad();
      });

    this.restoreFromUrl();
    this.loadOrders();
  }

  confirmExportPendingShipping(): void {
    this.showExportConfirm.set(true);
  }

  cancelExportPendingShipping(): void {
    this.showExportConfirm.set(false);
  }

  confirmAndExportPendingShipping(): void {
    this.showExportConfirm.set(false);
    this.exportPendingShipping();
  }

  async exportPendingShipping(): Promise<void> {
    const status = this.statuses().find((s) => s.code?.toUpperCase() === 'PENDIENTE_ENVIO');
    if (!status) {
      this.exportError.set('No se encontró el estado PENDIENTE_ENVIO.');
      return;
    }

    this.isExporting.set(true);
    this.exportError.set('');
    this.exportIssues.set([]);
    this.exportSkipped.set([]);
    try {
      const res = await this.shippingExport.exportByStatus(status.id);
      if (res.count === 0) this.exportError.set('No hay órdenes SHALOM completas en PENDIENTE_ENVIO.');
      this.exportIssues.set(res.issues);
      this.exportSkipped.set(res.skipped);
    } catch (e) {
      console.error(e);
      this.exportError.set('No se pudo generar el Excel.');
    } finally {
      this.isExporting.set(false);
    }
  }

  private restoreFromUrl(): void {
    this.isRestoringFromUrl = true;
    const qp = this.route.snapshot.queryParamMap;

    const page = qp.get('page');
    const search = qp.get('search');
    const statusId = qp.get('statusId');

    this.currentPage.set(page ? +page : 0);
    this.search.set(search ?? '');
    this.selectedStatusId.set(statusId ? +statusId : undefined);
    this.isPaid.set(this.parseBool(qp.get('isPaid')));
    this.isPacked.set(this.parseBool(qp.get('isPacked')));

    this.isRestoringFromUrl = false;
  }

  private parseBool(value: string | null): boolean | undefined {
    if (value === 'false') return false;
    return undefined;
  }

  private syncUrlAndLoad(): void {
    if (this.isRestoringFromUrl) return;

    const queryParams: Record<string, string | number | boolean | null> = {
      page: this.currentPage() || null,
      search: this.search() || null,
      statusId: this.selectedStatusId() ?? null,
      isPaid: this.isPaid() ?? null,
      isPacked: this.isPacked() ?? null,
    };

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: '',
      replaceUrl: true,
    });

    this.loadOrders();
  }

  loadStatuses(): void {
    this.orderService
      .getStatuses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.statuses.set(res));
  }

  onStatusChange(value: string): void {
    this.selectedStatusId.set(value ? +value : undefined);
    this.currentPage.set(0);
    this.syncUrlAndLoad();
  }

  toggleFilter(filter: 'isPaid' | 'isPacked'): void {
    const sig = filter === 'isPaid' ? this.isPaid : this.isPacked;
    const next = sig() === false ? undefined : false;

    sig.set(next);
    this.currentPage.set(0);
    this.syncUrlAndLoad();
  }

  loadOrders(): void {
    this.loadRequest$.next();
  }

  createDefault(): void {
    this.isCreating.set(true);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    this.orderService
      .create({
        customerName: 'DEFAULT',
        customerAddress: 'NA',
        size: 'NA',
        dni: 'NA',
        shipper: 'SHALOM',
        description: 'NA',
        orderCode: '',
        orderStatusId: 1,
        costTotal: 0,
        total: 0,
        expiresAt: expiresAt.toISOString(),
        scheduledSendAt: null,
      })
      .pipe(finalize(() => this.isCreating.set(false)))
      .subscribe({
        next: (order) => this.router.navigate(['/manager/orders', order.id]),
        error: (err) => console.error(err),
      });
  }

  goToDetail(id: number): void {
    this.router.navigate(['/manager/orders', id]);
  }

  prevPage(): void {
    if (this.currentPage() > 0) {
      this.currentPage.update((p) => p - 1);
      this.syncUrlAndLoad();
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  nextPage(): void {
    const p = this.page();
    if (p && !p.last) {
      this.currentPage.update((pg) => pg + 1);
      this.syncUrlAndLoad();
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  onSearch(value: string): void {
    this.selectedStatusId.set(undefined);
    if (this.statusSelect) {
      this.statusSelect.nativeElement.value = '';
    }
    this.searchSubject.next(value.trim());
  }

  confirmCreate(): void {
    this.showCreateConfirm.set(true);
    this.newCustomerName.set('');
    this.selectedCustomerForCreate.set(null);
    this.createAsQuote.set(false);
  }

  cancelCreate(): void {
    this.showCreateConfirm.set(false);
    this.selectedCustomerForCreate.set(null);
    this.createAsQuote.set(false);
  }

  onCreateCustomerSelected(customer: CustomerResponse): void {
    this.selectedCustomerForCreate.set(customer);
    this.newCustomerName.set(customer.name);
  }

  confirmAndCreate(): void {
    const name = this.newCustomerName().trim();
    if (!name) return;
    const selected = this.selectedCustomerForCreate();
    const asQuote = this.createAsQuote();
    this.showCreateConfirm.set(false);
    this.createDefaultWithName(name, selected, asQuote);
  }

  createDefaultWithName(
    customerName: string,
    customer: CustomerResponse | null = null,
    asQuote = false
  ): void {
    this.isCreating.set(true);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    const quotedStatus = this.statuses().find(
      (s) => s.reservesStock === false || s.code === 'QUOTE'
    );
    const orderStatusId = asQuote && quotedStatus ? quotedStatus.id : 1;

    this.orderService
      .create({
        customerId: customer?.id ?? null,
        customerName,
        customerAlias: customer?.alias ?? '',
        customerAddress: customer?.address || 'NA',
        size: 'NA',
        dni: customer?.dni || 'NA',
        shipper: 'SHALOM',
        description: 'NA',
        orderCode: '',
        orderStatusId,
        costTotal: 0,
        total: 0,
        expiresAt: expiresAt.toISOString(),
        scheduledSendAt: null,
      })
      .pipe(finalize(() => this.isCreating.set(false)))
      .subscribe({
        next: (order) => this.router.navigate(['/manager/orders', order.id]),
        error: (err) => console.error(err),
      });
  }

  private computeDaysElapsed(createdAt: string | null | undefined): number {
    if (!createdAt) return 0;
    const created = new Date(createdAt);
    const now = new Date();
    const createdMidnight = new Date(created.getFullYear(), created.getMonth(), created.getDate());
    const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffMs = nowMidnight.getTime() - createdMidnight.getTime();
    return Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));
  }

  private computeShippingState(scheduledSendAt: string | null | undefined): 'today' | 'overdue' | 'upcoming' | null {
    if (!scheduledSendAt) return null;
    const d = new Date(scheduledSendAt);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    const schedDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (schedDay === today) return 'today';
    if (schedDay < today) return 'overdue';
    return 'upcoming';
  }
}
