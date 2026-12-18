import { Component, OnInit, signal, computed, Input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { OrderService } from '../../../services/order.service';
import { OrderResponseFull } from '../../../models/order-response-full.model';
import { OrderStatusResponse, OrderStockCheckResponse } from '../../../models/order-status-response.model';
import { AddressAutocomplete } from '../../address-autocomplete/address-autocomplete';
import { CustomerAutocomplete } from '../../../../customers/components/customer-autocomplete/customer-autocomplete';
import { CustomerResponse } from '../../../../customers/models/customer.model';
import { CustomerService } from '../../../../customers/services/customer.service';

@Component({
  selector: 'app-order-main-detail',
  imports: [CommonModule, ReactiveFormsModule, RouterLink, AddressAutocomplete, CustomerAutocomplete],
  templateUrl: './order-main-detail.html',
  styleUrl: './order-main-detail.scss',
})
export class OrderMainDetail {
  
  readonly sizes = ['XXS', 'XS', 'S', 'M', 'L'];

  @Input({ required: true }) orderId!: number;
  @Input() set orderData(value: OrderResponseFull | null | undefined) {
    if (value) {
      this.order.set(value);
    }
  }
  readonly statusChanged = output<void>();
  
  order    = signal<OrderResponseFull | null>(null);
  statuses = signal<OrderStatusResponse[]>([]);
  copied = signal(false);
  

  isLoading  = signal(false);
  isDeleting = signal(false);
  isSaving   = signal(false);
  isCreatingCustomer = signal(false);
  hasError   = signal(false);
  isEditing  = signal(false);
  showDeleteConfirm = signal(false);
  saveError  = signal<string | null>(null);

  // Cotización / Activación
  showQuoteConfirm = signal(false);
  showActivateModal = signal(false);
  isCheckingStock = signal(false);
  isChangingStatus = signal(false);
  stockCheck = signal<OrderStockCheckResponse | null>(null);
  stockCheckError = signal<string | null>(null);
  targetActiveStatusId = signal<number | null>(null);

  isGeneratingPdf = signal(false);

  currentStatus = computed(() =>
    this.statuses().find(s => s.id === this.order()?.orderStatusId) ?? this.order()?.orderStatus ?? null
  );

  isQuoted = computed(() =>
    this.currentStatus()?.reservesStock === false || this.currentStatus()?.code === 'QUOTED'
  );

  quotedStatus = computed(() =>
    this.statuses().find(s => s.reservesStock === false || s.code === 'QUOTED') ?? null
  );

  activeStatuses = computed(() =>
    this.statuses().filter(s => s.reservesStock !== false && s.code !== 'QUOTED')
  );

  orderUrl = computed(() =>
    `${window.location.origin}/orders/${this.order()!.publicToken}`
  );

  copyOrderUrl() {
  navigator.clipboard.writeText(this.orderUrl());
  this.copied.set(true);
  setTimeout(() => this.copied.set(false), 2000);
}

  form!: FormGroup;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private orderService: OrderService,
    private customerService: CustomerService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.buildForm();
    if (!this.orderId) {
      this.orderId = Number(this.route.snapshot.paramMap.get('id'));
    }
    this.loadStatuses();
    if (this.orderId && !this.order()) this.loadOrder();
  }

  deleteConfirmInput = signal('');

  private buildForm(): void {
  this.form = this.fb.group({
    customerId: [null],
    customerName: ['', Validators.required],
    customerAlias: [''],
    customerAddress: [''],
    size: [''],
    dni: [''],
    shipper: [''],
    description: [''],
    orderStatusId: [null, Validators.required],
    expiresAt: [null],
    scheduledSendAt: [null],
    publicToken: ['']
  });
}

  loadStatuses(): void {
    this.orderService.getStatuses().subscribe({
      next: s => this.statuses.set(s),
      error: err => console.error(err),
    });
  }

  loadOrder(): void {
    this.isLoading.set(true);
    this.hasError.set(false);
    this.orderService
      .getFullById(this.orderId)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: o => this.order.set(o),
        error: err => { console.error(err); this.hasError.set(true); },
      });
  }

  reloadOrder(): void {
    this.orderService.getFullById(this.orderId).subscribe({
      next: o => this.order.set(o),
    });
  }

  startEdit(): void {
    const o = this.order();
    if (!o) return;

    this.form.patchValue({
      customerId: o.customerId ?? null,
      customerName: o.customerName,
      customerAlias: o.customerAlias ?? '',
      customerAddress: o.customerAddress,
      size: o.size,
      dni: o.dni,
      shipper: o.shipper,
      description: o.description,
      orderStatusId: o.orderStatusId,
      expiresAt: o.expiresAt
        ? this.toDateTimeLocal(o.expiresAt)
        : null,
      scheduledSendAt: o.scheduledSendAt ? this.toDateTimeLocal(o.scheduledSendAt) : null,
      publicToken: o.publicToken
    });

    this.isEditing.set(true);
  }

  onCustomerSelected(customer: CustomerResponse): void {
    this.form.patchValue({
      customerId: customer.id,
      customerName: customer.name,
      customerAlias: customer.alias ?? '',
      customerAddress: customer.address ?? '',
      dni: customer.dni ?? '',
    });
  }

  onCustomerCleared(): void {
    if (this.form.get('customerId')?.value !== null) {
      this.form.patchValue({ customerId: null });
    }
  }

  createAndLinkCustomer(): void {
    const value = this.form.getRawValue();
    const name = String(value.customerName ?? '').trim();
    if (!name || value.customerId || this.isCreatingCustomer()) return;

    this.isCreatingCustomer.set(true);
    this.saveError.set(null);
    this.customerService.create({
      name,
      alias: String(value.customerAlias ?? '').trim(),
      address: String(value.customerAddress ?? '').trim(),
      dni: String(value.dni ?? '').trim(),
    }).pipe(finalize(() => this.isCreatingCustomer.set(false))).subscribe({
      next: customer => {
        this.form.patchValue({ customerId: customer.id });
        this.save();
      },
      error: err => this.saveError.set(err?.error?.message ?? 'No se pudo crear el cliente.'),
    });
  }

  cancelEdit(): void {
    this.isEditing.set(false);
    // Recarga para descartar cualquier cambio visual
    this.orderService.getById(this.orderId).subscribe({
      next: o => this.order.set(o as OrderResponseFull),
    });
  }

  toDateTimeLocal(dateStr: string): string {
    const d = new Date(dateStr);
    const pad = (n: number) => n.toString().padStart(2, '0');

    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }

    const value = {
      ...this.form.value,
      size: this.form.value.size?.toUpperCase(),
      scheduledSendAt: this.form.value.scheduledSendAt || null,
    };

    this.isSaving.set(true);
    this.saveError.set(null);
    this.orderService
      .update(this.orderId, value)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: updated => {
          const current = this.order();
          this.order.set(current ? { ...current, ...updated } : (updated as OrderResponseFull));
          this.isEditing.set(false);
          this.statusChanged.emit();
        },
        error: err => {
          console.error(err);
          this.saveError.set(
            err?.error?.message ?? 'No se pudieron guardar los cambios.'
          );
        },
      });
  }

  // ── Cotización ↔ Activar orden ───────────────────────────────────
  openQuoteConfirm(): void {
    this.stockCheckError.set(null);
    this.showQuoteConfirm.set(true);
  }

  cancelQuoteConfirm(): void {
    this.showQuoteConfirm.set(false);
  }

  confirmMoveToQuote(): void {
    const q = this.quotedStatus();
    if (!q) return;
    this.isChangingStatus.set(true);
    this.stockCheckError.set(null);
    this.orderService
      .changeStatus(this.orderId, q.id)
      .pipe(finalize(() => this.isChangingStatus.set(false)))
      .subscribe({
        next: updated => {
          const current = this.order();
          this.order.set(current ? { ...current, ...updated } : (updated as OrderResponseFull));
          this.showQuoteConfirm.set(false);
          this.statusChanged.emit();
        },
        error: err => {
          console.error(err);
          this.stockCheckError.set(err?.error?.message ?? 'No se pudo pasar la orden a cotización.');
        },
      });
  }

  openActivateModal(): void {
    const actives = this.activeStatuses();
    if (!this.targetActiveStatusId() && actives.length > 0) {
      this.targetActiveStatusId.set(actives[0].id);
    }
    this.stockCheck.set(null);
    this.stockCheckError.set(null);
    this.showActivateModal.set(true);
    this.runStockCheck();
  }

  closeActivateModal(): void {
    this.showActivateModal.set(false);
  }

  runStockCheck(): void {
    this.isCheckingStock.set(true);
    this.stockCheckError.set(null);
    this.orderService
      .checkStock(this.orderId)
      .pipe(finalize(() => this.isCheckingStock.set(false)))
      .subscribe({
        next: res => this.stockCheck.set(res),
        error: err => {
          console.error(err);
          this.stockCheckError.set('No se pudo verificar la disponibilidad de stock.');
        },
      });
  }

  confirmActivateOrder(): void {
    const targetId = this.targetActiveStatusId();
    if (!targetId) return;
    this.isChangingStatus.set(true);
    this.stockCheckError.set(null);
    this.orderService
      .changeStatus(this.orderId, targetId)
      .pipe(finalize(() => this.isChangingStatus.set(false)))
      .subscribe({
        next: updated => {
          const current = this.order();
          this.order.set(current ? { ...current, ...updated } : (updated as OrderResponseFull));
          this.showActivateModal.set(false);
          this.statusChanged.emit();
        },
        error: err => {
          console.error(err);
          if (err?.error?.items) {
            this.stockCheck.set({ allAvailable: false, items: err.error.items });
          }
          this.stockCheckError.set(
            err?.error?.message ?? 'Stock insuficiente para confirmar la orden.'
          );
        },
      });
  }

  isInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!(c && c.invalid && c.touched);
  }

  confirmDelete(): void {
    this.deleteConfirmInput.set('');
    this.showDeleteConfirm.set(true);
  }
  cancelDelete():  void { this.showDeleteConfirm.set(false); }

  deleteOrder(): void {
  if (this.deleteConfirmInput() !== this.order()!.orderCode) return;
  this.isDeleting.set(true);
  this.orderService
    .delete(this.orderId)
    .pipe(finalize(() => this.isDeleting.set(false)))
    .subscribe({
      next: () => this.router.navigate(['/manager/orders']),
      error: err => console.error(err),
    });
}

  goBack(): void { this.router.navigate(['/manager/orders']); }

  

}
