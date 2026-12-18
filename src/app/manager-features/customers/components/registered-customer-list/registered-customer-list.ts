import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { finalize } from 'rxjs';
import { AuthService, RegisteredGuestCustomer } from '../../../authentication/services/auth.service';

@Component({
  selector: 'app-registered-customer-list',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './registered-customer-list.html',
})
export class RegisteredCustomerList implements OnInit {
  private readonly authService = inject(AuthService);

  readonly customers = signal<RegisteredGuestCustomer[]>([]);
  readonly search = signal('');
  readonly isLoading = signal(false);
  readonly error = signal('');
  readonly filteredCustomers = computed(() => {
    const term = this.search().trim().toLowerCase();
    if (!term) return this.customers();
    return this.customers().filter(customer =>
      [customer.name, customer.email, customer.phone, customer.dni]
        .some(value => value?.toLowerCase().includes(term))
    );
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.error.set('');
    this.authService.getRegisteredGuestCustomers()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: customers => this.customers.set(customers),
        error: err => this.error.set(err.status === 401
          ? 'Tu sesión manager expiró. Cierra sesión y vuelve a iniciar sesión.'
          : err.error?.message || 'No se pudieron cargar los clientes registrados.'),
      });
  }

  updateSearch(value: string): void {
    this.search.set(value);
  }

  cartTotal(customer: RegisteredGuestCustomer): number {
    return customer.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }
}
