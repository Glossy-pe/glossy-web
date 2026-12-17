import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { CustomerDetailResponse } from '../../models/customer.model';
import { CustomerService } from '../../services/customer.service';
import { OrderService } from '../../../orders/services/order.service';
import { OrderResponseFull } from '../../../orders/models/order-response-full.model';
import { AddressAutocomplete } from '../../../orders/components/address-autocomplete/address-autocomplete';

@Component({
  selector: 'app-customer-detail',
  imports: [CommonModule, ReactiveFormsModule, RouterLink, AddressAutocomplete],
  templateUrl: './customer-detail.html',
  styleUrl: './customer-detail.scss',
})
export class CustomerDetail implements OnInit {
  private customerId = 0;

  customer = signal<CustomerDetailResponse | null>(null);
  isLoading = signal(false);
  hasError = signal(false);
  isEditing = signal(false);
  isSaving = signal(false);
  isDeleting = signal(false);
  isCreatingOrder = signal(false);
  showDeleteConfirm = signal(false);

  form!: FormGroup;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private fb: FormBuilder,
    private customerService: CustomerService,
    private orderService: OrderService
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      name: ['', Validators.required],
      alias: [''],
      dni: [''],
      address: [''],
    });

    this.customerId = Number(this.route.snapshot.paramMap.get('id'));
    if (this.customerId) {
      this.loadCustomer();
    }
  }

  loadCustomer(): void {
    this.isLoading.set(true);
    this.hasError.set(false);

    this.customerService
      .getById(this.customerId)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (c) => this.customer.set(c),
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
  }

  startEdit(): void {
    const c = this.customer();
    if (!c) return;
    this.form.patchValue({
      name: c.name,
      alias: c.alias ?? '',
      dni: c.dni ?? '',
      address: c.address ?? '',
    });
    this.isEditing.set(true);
  }

  cancelEdit(): void {
    this.isEditing.set(false);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    this.customerService
      .update(this.customerId, this.form.value)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (updated) => {
          const current = this.customer();
          if (current) {
            this.customer.set({
              ...current,
              name: updated.name,
              alias: updated.alias,
              dni: updated.dni,
              address: updated.address,
              updatedAt: updated.updatedAt,
            });
          }
          this.isEditing.set(false);
        },
        error: (err) => console.error(err),
      });
  }

  confirmDelete(): void {
    this.showDeleteConfirm.set(true);
  }

  cancelDelete(): void {
    this.showDeleteConfirm.set(false);
  }

  deleteCustomer(): void {
    this.isDeleting.set(true);
    this.customerService
      .delete(this.customerId)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => this.router.navigate(['/manager/customers']),
        error: (err) => console.error(err),
      });
  }

  createOrderForCustomer(): void {
    const c = this.customer();
    if (!c) return;

    this.isCreatingOrder.set(true);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    this.orderService
      .create({
        customerId: c.id,
        customerName: c.name,
        customerAlias: c.alias ?? '',
        customerAddress: c.address || 'NA',
        size: 'NA',
        dni: c.dni || 'NA',
        shipper: 'SHALOM',
        description: 'NA',
        orderCode: '',
        orderStatusId: 1,
        costTotal: 0,
        total: 0,
        expiresAt: expiresAt.toISOString(),
        scheduledSendAt: null,
      })
      .pipe(finalize(() => this.isCreatingOrder.set(false)))
      .subscribe({
        next: (order) => this.router.navigate(['/manager/orders', order.id]),
        error: (err) => console.error(err),
      });
  }

  goBack(): void {
    this.router.navigate(['/manager/customers']);
  }

  isInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!(c && c.invalid && c.touched);
  }

  getTotalQuantity(order: OrderResponseFull): number {
    return order.items.reduce((sum, i) => sum + (i.quantity ?? 0), 0);
  }

  getPackedQuantity(order: OrderResponseFull): number {
    return order.items
      .filter((i) => i.isPacked === true)
      .reduce((sum, i) => sum + (i.quantity ?? 0), 0);
  }

  getPaidAmount(order: OrderResponseFull): number {
    return order.items.reduce((sum, i) => sum + (i.amountPaid ?? 0), 0);
  }
}
