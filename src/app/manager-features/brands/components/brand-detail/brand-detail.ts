import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { BrandDetailResponse } from '../../models/brand.model';
import { BrandService } from '../../services/brand.service';

@Component({
  selector: 'app-brand-detail',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './brand-detail.html',
  styleUrl: './brand-detail.scss',
})
export class BrandDetail implements OnInit {
  private brandId = 0;

  brand = signal<BrandDetailResponse | null>(null);
  isLoading = signal(false);
  hasError = signal(false);
  isEditing = signal(false);
  isSaving = signal(false);
  isDeleting = signal(false);
  showDeleteConfirm = signal(false);
  saveError = signal('');

  form!: FormGroup;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private fb: FormBuilder,
    private brandService: BrandService
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      name: ['', Validators.required],
      description: [''],
      active: [true],
    });
    this.brandId = Number(this.route.snapshot.paramMap.get('id'));
    if (this.brandId) this.loadBrand();
  }

  loadBrand(): void {
    this.isLoading.set(true);
    this.hasError.set(false);
    this.brandService
      .getById(this.brandId)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (b) => this.brand.set(b),
        error: (err) => {
          console.error(err);
          this.hasError.set(true);
        },
      });
  }

  startEdit(): void {
    const b = this.brand();
    if (!b) return;
    this.form.patchValue({
      name: b.name,
      description: b.description ?? '',
      active: b.active,
    });
    this.saveError.set('');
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
    this.saveError.set('');
    this.brandService
      .update(this.brandId, this.form.value)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (updated) => {
          const cur = this.brand();
          if (cur) {
            this.brand.set({
              ...cur,
              name: updated.name,
              slug: updated.slug,
              description: updated.description,
              active: updated.active,
              updatedAt: updated.updatedAt,
            });
          }
          this.isEditing.set(false);
        },
        error: (err) => {
          console.error(err);
          this.saveError.set(err?.error?.message ?? 'No se pudo actualizar la marca.');
        },
      });
  }

  confirmDelete(): void {
    this.showDeleteConfirm.set(true);
  }

  cancelDelete(): void {
    this.showDeleteConfirm.set(false);
  }

  deleteBrand(): void {
    this.isDeleting.set(true);
    this.brandService
      .delete(this.brandId)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => this.router.navigate(['/manager/brands']),
        error: (err) => console.error(err),
      });
  }

  goBack(): void {
    this.router.navigate(['/manager/brands']);
  }
}
