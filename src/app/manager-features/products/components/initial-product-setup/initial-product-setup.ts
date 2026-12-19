import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../../../environments/environment';

export interface InitialProductSetupResult {
  productId: number;
  variantsCreated: number;
  boxesAdded: number;
}

@Component({
  selector: 'app-initial-product-setup',
  imports: [CommonModule, FormsModule],
  templateUrl: './initial-product-setup.html',
})
export class InitialProductSetup {
  productId = input.required<number>();
  completed = output<InitialProductSetupResult>();

  unitsPerBox = signal<number | null>(27);
  variantCount = signal<number | null>(3);
  costPerBox = signal<number | null>(null);
  pricePerUnit = signal<number | null>(null);
  boxCount = signal<number | null>(0);
  saving = signal(false);
  error = signal('');

  unitsPerVariant = computed(() => {
    const units = this.unitsPerBox();
    const variants = this.variantCount();
    return units && variants && units % variants === 0 ? units / variants : null;
  });

  costPerUnit = computed(() => {
    const cost = this.costPerBox();
    const units = this.unitsPerBox();
    return cost != null && units ? cost / units : null;
  });

  pricePerBox = computed(() => {
    const price = this.pricePerUnit();
    const units = this.unitsPerBox();
    return price != null && units ? price * units : null;
  });

  canSubmit = computed(() => Number.isInteger(this.unitsPerBox()) && (this.unitsPerBox() ?? 0) >= 1
    && Number.isInteger(this.variantCount()) && this.unitsPerVariant() !== null
    && this.variantCount() !== null && this.variantCount()! >= 1 && this.variantCount()! <= 100
    && this.costPerBox() !== null && this.costPerBox()! >= 0
    && this.pricePerUnit() !== null && this.pricePerUnit()! >= 0
    && this.boxCount() !== null && Number.isInteger(this.boxCount())
    && this.boxCount()! >= 0 && this.boxCount()! <= 100
    && !this.saving());

  constructor(private readonly http: HttpClient) {}

  submit(): void {
    if (!this.canSubmit()) return;
    this.error.set('');
    this.saving.set(true);
    this.http.post<InitialProductSetupResult>(
      `${environment.apiUrl}/api/manager/products/${this.productId()}/initial-stock-setup`,
      {
        unitsPerBox: this.unitsPerBox(),
        variantCount: this.variantCount(),
        costPerBox: this.costPerBox(),
        pricePerUnit: this.pricePerUnit(),
        boxCount: this.boxCount(),
      },
    ).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: result => this.completed.emit(result),
      error: err => this.error.set(err?.error?.message ?? 'No se pudo configurar el producto.'),
    });
  }
}
