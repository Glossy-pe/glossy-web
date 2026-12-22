import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize } from 'rxjs/operators';
import { PageResponse } from '../../../../../shared/models/page-response.model';
import { CustomerResponse } from '../../models/customer.model';
import { CustomerService } from '../../services/customer.service';
import { AddressAutocomplete } from '../../../orders/components/address-autocomplete/address-autocomplete';
import { AuthService, RegisteredGuestCustomer } from '../../../authentication/services/auth.service';

@Component({
  selector: 'app-customer-list',
  imports: [CommonModule, ReactiveFormsModule, RouterLink, AddressAutocomplete],
  templateUrl: './customer-list.html',
  styleUrl: './customer-list.scss',
})
export class CustomerList implements OnInit {
  private searchSubject = new Subject<string>();

  search = signal('');
  page = signal<PageResponse<CustomerResponse> | null>(null);
  isLoading = signal(false);
  hasError = signal(false);
  currentPage = signal(0);
  readonly pageSize = 12;

  showCreateModal = signal(false);
  isCreating = signal(false);
  createError = signal('');
  createForm!: FormGroup;
  guestAccounts = signal<RegisteredGuestCustomer[]>([]);
  guestAccountsLoaded = signal(false);

  constructor(
    private customerService: CustomerService,
    private authService: AuthService,
    private fb: FormBuilder,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.createForm = this.fb.group({
      name: ['', Validators.required],
      alias: [''],
      dni: [''],
      address: [''],
      guestAccountUsername: [''],
      guestAccountEmail: [''],
    });

    this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe((value) => {
        this.search.set(value);
        this.currentPage.set(0);
        this.loadCustomers();
      });

    this.loadCustomers();
  }

  loadCustomers(): void {
    this.isLoading.set(true);
    this.hasError.set(false);

    this.customerService
      .getAll(this.currentPage(), this.pageSize, this.search())
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (p) => this.page.set(p),
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
  }

  onSearch(value: string): void {
    this.searchSubject.next(value.trim());
  }

  openCreateModal(): void {
    this.createForm.reset({
      name: '',
      alias: '',
      dni: '',
      address: '',
      guestAccountUsername: '',
      guestAccountEmail: '',
    });
    this.createError.set('');
    this.showCreateModal.set(true);
    if (!this.guestAccountsLoaded()) {
      this.authService.getRegisteredGuestCustomers().subscribe({
        next: list => {
          this.guestAccounts.set(list);
          this.guestAccountsLoaded.set(true);
        },
        error: () => {},
      });
    }
  }

  onCreateGuestAccountChange(username: string): void {
    if (!username) {
      this.createForm.patchValue({ guestAccountUsername: '', guestAccountEmail: '' });
      return;
    }
    const found = this.guestAccounts().find(a => a.username === username);
    this.createForm.patchValue({
      guestAccountUsername: username,
      guestAccountEmail: found?.email || username,
    });
  }

  closeCreateModal(): void {
    this.showCreateModal.set(false);
  }

  createCustomer(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    this.isCreating.set(true);
    this.createError.set('');

    this.customerService
      .create(this.createForm.value)
      .pipe(finalize(() => this.isCreating.set(false)))
      .subscribe({
        next: (created) => {
          this.showCreateModal.set(false);
          this.router.navigate(['/manager/customers', created.id]);
        },
        error: (err) => {
          console.error(err);
          this.createError.set(err?.error?.message || 'No se pudo crear el cliente.');
        },
      });
  }

  goToDetail(id: number): void {
    this.router.navigate(['/manager/customers', id]);
  }

  prevPage(): void {
    if (this.currentPage() > 0) {
      this.currentPage.update((p) => p - 1);
      this.loadCustomers();
    }
  }

  nextPage(): void {
    const p = this.page();
    if (p && !p.last) {
      this.currentPage.update((pg) => pg + 1);
      this.loadCustomers();
    }
  }

  isInvalid(name: string): boolean {
    const c = this.createForm.get(name);
    return !!(c && c.invalid && c.touched);
  }
}
