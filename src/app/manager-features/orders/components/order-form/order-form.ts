import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { OrderService } from '../../services/order.service';
import { OrderStatusResponse } from '../../models/order-status-response.model';
import { CustomerAutocomplete } from '../../../customers/components/customer-autocomplete/customer-autocomplete';
import { CustomerResponse } from '../../../customers/models/customer.model';
import { CustomerService } from '../../../customers/services/customer.service';
import { AddressAutocomplete } from '../address-autocomplete/address-autocomplete';

@Component({
  selector: 'app-order-form',
  imports: [CommonModule, ReactiveFormsModule, CustomerAutocomplete, AddressAutocomplete],
  templateUrl: './order-form.html',
  styleUrl: './order-form.scss',
})
export class OrderForm implements OnInit {
  isLoading = signal(false);
  isSaving = signal(false);
  hasError = signal(false);
  isCreatingCustomer = signal(false);
  customerCreateError = signal<string | null>(null);
  statuses = signal<OrderStatusResponse[]>([]);
  

  form!: FormGroup;
  private orderId = 0;
  isEditMode = computed(() => !!this.orderId);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private orderService: OrderService,
    private customerService: CustomerService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.buildForm();
    this.orderId = Number(this.route.snapshot.paramMap.get('id') ?? 0);
    this.loadStatuses();
    if (this.isEditMode()) this.loadOrder();
  }

  private buildForm(): void {
    this.form = this.fb.group({
      customerId:      [null],
      customerName:    ['',   Validators.required],
      customerAlias:   [''],
      dni:             [''],
      customerAddress: [''],
      // orderCode:       ['',   Validators.required],
      orderStatusId:   [null, Validators.required],
      // costTotal:       [0,    [Validators.required, Validators.min(0)]],
      // total:           [0,    [Validators.required, Validators.min(0)]],
    });
  }

  onCustomerSelected(customer: CustomerResponse): void {
    this.form.patchValue({
      customerId: customer.id,
      customerName: customer.name,
      customerAlias: customer.alias ?? '',
      dni: customer.dni ?? '',
      customerAddress: customer.address ?? '',
    });
  }

  onCustomerCleared(): void {
    if (this.form.get('customerId')?.value !== null) {
      this.form.patchValue({ customerId: null });
    }
  }

  createCustomerFromOrder(): void {
    const value = this.form.getRawValue();
    const name = String(value.customerName ?? '').trim();
    if (!name || value.customerId || this.isCreatingCustomer()) return;

    this.isCreatingCustomer.set(true);
    this.customerCreateError.set(null);
    this.customerService.create({
      name,
      alias: String(value.customerAlias ?? '').trim(),
      address: String(value.customerAddress ?? '').trim(),
      dni: String(value.dni ?? '').trim(),
    }).pipe(finalize(() => this.isCreatingCustomer.set(false))).subscribe({
      next: customer => this.onCustomerSelected(customer),
      error: () => this.customerCreateError.set('No se pudo crear el cliente.'),
    });
  }

  loadStatuses(): void {
    this.orderService.getStatuses().subscribe({
      next: (s) => this.statuses.set(s),
      error: (err) => console.error(err),
    });
  }

  loadOrder(): void {
    this.isLoading.set(true);
    this.hasError.set(false);

    this.orderService
      .getById(this.orderId)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (o) => this.form.patchValue(o),
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);

    const op$ = this.isEditMode()
      ? this.orderService.update(this.orderId, this.form.value)
      : this.orderService.create(this.form.value);

    op$.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: (saved) => this.router.navigate(['/manager/orders', saved.id]),
      error: (err) => console.error(err),
    });
  }

  goBack(): void {
    this.router.navigate(['/manager/orders']);
  }

  isInvalid(name: string): boolean {
    const c = this.form.get(name);
    return !!(c && c.invalid && c.touched);
  }
}
