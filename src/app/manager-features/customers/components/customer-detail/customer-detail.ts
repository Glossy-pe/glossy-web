import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { CustomerDetailResponse } from '../../models/customer.model';
import { CustomerService } from '../../services/customer.service';
import { OrderService } from '../../../orders/services/order.service';
import { OrderResponseFull } from '../../../orders/models/order-response-full.model';
import { AddressAutocomplete } from '../../../orders/components/address-autocomplete/address-autocomplete';
import { OrderResponse } from '../../../orders/models/order-response.model';
import { AuthService, RegisteredGuestCustomer } from '../../../authentication/services/auth.service';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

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
  recommendedOrders = signal<OrderResponse[]>([]);
  recommendationsVisible = signal(true);
  isSearchingRecommendations = signal(false);
  linkingOrderId = signal<number | null>(null);
  recommendationError = signal<string | null>(null);
  showDeleteConfirm = signal(false);
  saveError = signal<string | null>(null);

  guestAccounts = signal<RegisteredGuestCustomer[]>([]);
  guestAccountsLoaded = signal(false);
  isLoadingGuestAccounts = signal(false);
  guestSearch = signal('');
  filteredGuestAccounts = computed(() => {
    const term = this.guestSearch().trim().toLowerCase();
    const list = this.guestAccounts();
    if (!term) return list.slice(0, 8);
    return list
      .filter(acc =>
        [acc.name, acc.email, acc.username, acc.phone, acc.dni].some(v =>
          v?.toLowerCase().includes(term)
        )
      )
      .slice(0, 8);
  });

  form!: FormGroup;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private fb: FormBuilder,
    private customerService: CustomerService,
    private orderService: OrderService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      name: ['', Validators.required],
      alias: [''],
      dni: [''],
      address: [''],
      guestAccountUsername: [''],
      guestAccountEmail: [''],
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
        next: (c) => {
          this.customer.set(c);
          this.recommendationsVisible.set(!this.recommendationsDismissed());
          if (this.recommendationsVisible()) this.loadRecommendedOrders();
        },
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
  }

  searchRecommendedOrders(): void {
    this.recommendationsVisible.set(true);
    this.setRecommendationsDismissed(false);
    this.loadRecommendedOrders();
  }

  dismissRecommendations(): void {
    this.recommendationsVisible.set(false);
    this.setRecommendationsDismissed(true);
  }

  linkRecommendedOrder(order: OrderResponse): void {
    const customer = this.customer();
    if (!customer || order.customerId != null || this.linkingOrderId() !== null) return;

    this.linkingOrderId.set(order.id);
    this.orderService.update(order.id, {
      customerId: customer.id,
      customerName: customer.name,
      customerAlias: customer.alias ?? '',
      customerAddress: customer.address ?? '',
      size: order.size ?? '',
      dni: customer.dni ?? '',
      shipper: order.shipper ?? '',
      description: order.description ?? '',
      orderCode: order.orderCode,
      orderStatusId: order.orderStatusId,
      costTotal: order.costTotal ?? 0,
      total: order.total ?? 0,
      expiresAt: order.expiresAt,
      scheduledSendAt: order.scheduledSendAt,
    }).pipe(finalize(() => this.linkingOrderId.set(null))).subscribe({
      next: () => this.loadCustomer(),
      error: err => {
        console.error(err);
        this.recommendationError.set('No se pudo vincular la orden.');
      },
    });
  }

  private loadRecommendedOrders(): void {
    const customer = this.customer();
    if (!customer || this.isSearchingRecommendations()) return;

    const terms = this.searchTerms(customer);
    if (terms.length === 0) {
      this.recommendedOrders.set([]);
      return;
    }

    this.isSearchingRecommendations.set(true);
    this.recommendationError.set(null);
    forkJoin(terms.map(term =>
      this.orderService.search(term, undefined, 30).pipe(catchError(() => of([] as OrderResponse[])))
    )).pipe(finalize(() => this.isSearchingRecommendations.set(false))).subscribe(results => {
      const linkedIds = new Set(customer.orders.map(order => order.id));
      const unique = new Map<number, OrderResponse>();
      for (const order of results.flat()) {
        if (
          order.customerId == null &&
          !linkedIds.has(order.id) &&
          this.matchesCustomerName(customer.name, order.customerName)
        ) {
          unique.set(order.id, order);
        }
      }
      this.recommendedOrders.set([...unique.values()].sort((a, b) => b.id - a.id));
    });
  }

  private searchTerms(customer: CustomerDetailResponse): string[] {
    const name = customer.name.trim();
    return name ? [name] : [];
  }

  private matchesCustomerName(customerName: string, orderCustomerName: string | null | undefined): boolean {
    const normalize = (value: string): string =>
      value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const normalizedName = normalize(customerName).replace(/[^a-z0-9]/g, '');
    const normalizedOrder = normalize(orderCustomerName ?? '').replace(/[^a-z0-9]/g, '');
    if (!normalizedName || !normalizedOrder) return false;

    // For phone or DNI style names, require the complete digit sequence. Matching
    // one short digit group creates unrelated recommendations.
    const digits = customerName.replace(/\D/g, '');
    if (digits.length >= 6) return orderCustomerName!.replace(/\D/g, '').includes(digits);
    if (normalizedOrder.includes(normalizedName)) return true;

    const tokens = normalize(customerName).match(/[a-z0-9]+/g) ?? [];
    const matchingTokens = tokens.filter(token => token.length >= 3 && normalize(orderCustomerName ?? '').includes(token));
    const requiredMatches = tokens.length === 1 ? 1 : Math.max(2, Math.ceil(tokens.length * 0.67));
    return matchingTokens.length >= requiredMatches;
  }

  private recommendationsDismissed(): boolean {
    return typeof localStorage !== 'undefined'
      && localStorage.getItem(`customer-${this.customerId}-recommendations-hidden`) === '1';
  }

  private setRecommendationsDismissed(dismissed: boolean): void {
    if (typeof localStorage === 'undefined') return;
    const key = `customer-${this.customerId}-recommendations-hidden`;
    if (dismissed) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  }

  startEdit(): void {
    const c = this.customer();
    if (!c) return;
    this.saveError.set(null);
    this.guestSearch.set('');
    this.form.patchValue({
      name: c.name,
      alias: c.alias ?? '',
      dni: c.dni ?? '',
      address: c.address ?? '',
      guestAccountUsername: c.guestAccountUsername ?? '',
      guestAccountEmail: c.guestAccountEmail ?? '',
    });
    this.isEditing.set(true);
    this.ensureGuestAccountsLoaded();
  }

  private ensureGuestAccountsLoaded(): void {
    if (this.guestAccountsLoaded() || this.isLoadingGuestAccounts()) return;
    this.isLoadingGuestAccounts.set(true);
    this.authService
      .getRegisteredGuestCustomers()
      .pipe(finalize(() => this.isLoadingGuestAccounts.set(false)))
      .subscribe({
        next: list => {
          this.guestAccounts.set(list);
          this.guestAccountsLoaded.set(true);
        },
        error: err => console.error('No se pudieron cargar las cuentas guest:', err),
      });
  }

  selectGuestAccount(acc: RegisteredGuestCustomer): void {
    this.form.patchValue({
      guestAccountUsername: acc.username,
      guestAccountEmail: acc.email || acc.username,
    });
    this.guestSearch.set('');
  }

  clearGuestAccount(): void {
    this.form.patchValue({
      guestAccountUsername: '',
      guestAccountEmail: '',
    });
  }

  cancelEdit(): void {
    this.saveError.set(null);
    this.isEditing.set(false);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    this.saveError.set(null);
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
              guestAccountUsername: updated.guestAccountUsername ?? null,
              guestAccountEmail: updated.guestAccountEmail ?? null,
              updatedAt: updated.updatedAt,
            });
          }
          this.isEditing.set(false);
        },
        error: (err) => {
          console.error(err);
          this.saveError.set(err?.error?.message || 'No se pudieron guardar los cambios del cliente.');
        },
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
