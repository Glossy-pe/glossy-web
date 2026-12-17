import { Component, ElementRef, inject, Input, OnInit, signal, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, finalize } from 'rxjs/operators';
import { OrderService } from '../../services/order.service';
import { PageResponse } from '../../../../../shared/models/page-response.model';
import { OrderStatusResponse } from '../../models/order-status-response.model';
import { OrderResponseFull } from '../../models/order-response-full.model';
import { Subject } from 'rxjs';
import { ShippingExportService } from '../../../../public-features/tracking/services/shipping-export.service';
import { ShippingIssue, SkippedOrder } from '../../../../../shared/utils/shipping-excel.util';
import { CustomerAutocomplete } from '../../../customers/components/customer-autocomplete/customer-autocomplete';
import { CustomerResponse } from '../../../customers/models/customer.model';
@Component({
  selector: 'app-order-list',
  imports: [CommonModule, RouterLink, CustomerAutocomplete],
  templateUrl: './order-list.html',
  styleUrl: './order-list.scss',
})
export class OrderList implements OnInit {

  exportSkipped = signal<SkippedOrder[]>([]);
  private searchSubject = new Subject<string>();
  @ViewChild('statusSelect') statusSelect!: ElementRef<HTMLSelectElement>;

  private shippingExport = inject(ShippingExportService); // o en el constructor
isExporting = signal(false);
exportIssues = signal<ShippingIssue[]>([]);
exportError = signal('');

  search = signal('');
  page = signal<PageResponse<OrderResponseFull> | null>(null);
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

  // 👈 evita que la primera carga (leída de la URL) dispare otra navegación innecesaria
  private isRestoringFromUrl = false;

  constructor(
    private orderService: OrderService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.loadStatuses();

    this.searchSubject
      .pipe(debounceTime(400), distinctUntilChanged())
      .subscribe(value => {
        this.search.set(value);
        this.currentPage.set(0);
        this.syncUrlAndLoad();
      });

    this.restoreFromUrl();   // 👈 lee el estado inicial desde la URL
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
  const status = this.statuses().find(s => s.code?.toUpperCase() === 'PENDIENTE_ENVIO');
  if (!status) { this.exportError.set('No se encontró el estado PENDIENTE_ENVIO.'); return; }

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

  // 👈 Lee query params y setea signals sin volver a navegar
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

  // 👈 Centraliza: actualiza la URL (sin recargar la página) y luego pide los datos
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
    this.orderService.getStatuses().subscribe(res => {
      this.statuses.set(res);
    });
  }

  onStatusChange(value: string): void {
    this.selectedStatusId.set(value ? +value : undefined);
    this.currentPage.set(0);
    this.syncUrlAndLoad();
  }

  toggleFilter(filter: 'isPaid' | 'isPacked'): void {
    const map = {
      isPaid: this.isPaid,
      isPacked: this.isPacked,
    };

    const signal = map[filter];
    const next = signal() === false ? undefined : false;

    signal.set(next);
    this.currentPage.set(0);
    this.syncUrlAndLoad();
  }

  loadOrders(): void {
    this.isLoading.set(true);
    this.hasError.set(false);

    this.orderService
      .getAll(
        this.currentPage(),
        this.pageSize,
        this.search(),
        this.variantId,
        this.selectedStatusId(),
        this.isPaid(),
        this.isPacked()
      )
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (p) => this.page.set(p),
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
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
      this.currentPage.update(p => p - 1);
      this.syncUrlAndLoad();
    }
  }

  nextPage(): void {
    const p = this.page();
    if (p && !p.last) {
      this.currentPage.update(p => p + 1);
      this.syncUrlAndLoad();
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
      s => s.reservesStock === false || s.code === 'QUOTED'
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

  getTotalQuantity(order: OrderResponseFull): number {
    return order.items.reduce((sum, i) => sum + (i.quantity ?? 0), 0);
  }

  getPackedQuantity(order: OrderResponseFull): number {
    return order.items
      .filter(i => i.isPacked === true)
      .reduce((sum, i) => sum + (i.quantity ?? 0), 0);
  }
  
  getPaidAmount(order: OrderResponseFull): number {
    return order.items.reduce((sum, i) => sum + (i.amountPaid ?? 0), 0);
  }

  
getDaysElapsed(order: OrderResponseFull): number {
    if (!order.createdAt) return 0;
    const created = new Date(order.createdAt);
    const now = new Date();
    // normalizamos a medianoche para que cuente "días calendario"
    // y no se vea afectado por la hora exacta de creación
    const createdMidnight = new Date(created.getFullYear(), created.getMonth(), created.getDate());
    const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffMs = nowMidnight.getTime() - createdMidnight.getTime();
    return Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));
  }
  
}