import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { Router } from '@angular/router';
import { ProductService } from '../../services/product.service';
import { ProductSummary } from '../../models/product-summary.model';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CurrencyPipe, CfImagePipe],
  templateUrl: './product-card.html',
  styleUrl: './product-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCard {
  @Input({ required: true }) product!: ProductSummary;
  @Output() deleted = new EventEmitter<number>();

  confirmingDelete = signal(false);
  isDeleting = signal(false);
  deleteError = signal<string | null>(null);

  constructor(
    private productService: ProductService,
    private router: Router,
  ) {}

  goToDetail(id: number): void {
    this.router.navigate(['/manager/products', id]);
  }

  requestDelete(): void {
    this.confirmingDelete.set(true);
    this.deleteError.set(null);
  }

  cancelDelete(): void {
    this.confirmingDelete.set(false);
  }

  confirmDelete(): void {
    this.isDeleting.set(true);
    this.deleteError.set(null);

    this.productService.delete(this.product.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.deleted.emit(this.product.id);
      },
      error: () => {
        this.isDeleting.set(false);
        this.confirmingDelete.set(false);
        this.deleteError.set('No se pudo eliminar. Intenta de nuevo.');
      },
    });
  }
}
