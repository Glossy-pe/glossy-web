import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { BrandResponse } from '../../models/brand.model';
import { BrandService } from '../../services/brand.service';

@Component({
  selector: 'app-brand-list',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './brand-list.html',
  styleUrl: './brand-list.scss',
})
export class BrandList implements OnInit {
  brands = signal<BrandResponse[]>([]);
  search = signal('');
  isLoading = signal(false);
  hasError = signal(false);

  showCreateModal = signal(false);
  isCreating = signal(false);
  createError = signal('');
  createForm!: FormGroup;

  filteredBrands = computed(() => {
    const q = this.search().trim().toLowerCase();
    if (!q) return this.brands();
    return this.brands().filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.description ?? '').toLowerCase().includes(q)
    );
  });

  constructor(
    private brandService: BrandService,
    private fb: FormBuilder,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.createForm = this.fb.group({
      name: ['', Validators.required],
      description: [''],
      active: [true],
    });
    this.loadBrands();
  }

  loadBrands(): void {
    this.isLoading.set(true);
    this.hasError.set(false);
    this.brandService
      .getAll()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (list) => this.brands.set(list),
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
  }

  openCreateModal(): void {
    this.createForm.reset({ name: '', description: '', active: true });
    this.createError.set('');
    this.showCreateModal.set(true);
  }

  closeCreateModal(): void {
    this.showCreateModal.set(false);
  }

  createBrand(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    this.isCreating.set(true);
    this.createError.set('');
    this.brandService
      .create(this.createForm.value)
      .pipe(finalize(() => this.isCreating.set(false)))
      .subscribe({
        next: () => {
          this.showCreateModal.set(false);
          this.loadBrands();
        },
        error: (err) => {
          console.error(err);
          this.createError.set(err?.error?.message ?? 'No se pudo crear la marca.');
        },
      });
  }

  goToDetail(id: number): void {
    this.router.navigate(['/manager/brands', id]);
  }

  isInvalid(name: string): boolean {
    const c = this.createForm.get(name);
    return !!(c && c.invalid && c.touched);
  }
}
