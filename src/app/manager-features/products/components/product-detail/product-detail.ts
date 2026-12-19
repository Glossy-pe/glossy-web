import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ProductService } from '../../services/product.service';
import { ProductRequest } from '../../models/product-request.model';
import { ProductResponse } from '../../models/product-response.model';
import { VariantList } from '../../../variants/components/variant-list/variant-list';
import { ProductCard } from '../product-card/product-card';
import { ProductImagesList } from "../product-images-list/product-images-list";
import { ProductMainDetail } from "../product-main-detail/product-main-detail";
import { ProductOrders } from '../product-orders/product-orders';
import { VariantStockHistoryComponent } from '../../../variants/components/variant-stock-history/variant-stock-history';
import { VariantService } from '../../../variants/services/variant.service';
import { InitialProductSetup, InitialProductSetupResult } from '../initial-product-setup/initial-product-setup';
import { ProductStockEntryComponent } from '../product-stock-entry/product-stock-entry';
import { ProductDiscounts } from '../product-discounts/product-discounts';
import { BoxPresentationSection } from '../../../purchases/components/box-presentation-section/box-presentation-section';

@Component({
  selector: 'app-product-detail',
  imports: [CommonModule, VariantList, ProductCard, ProductImagesList, ProductMainDetail, ProductOrders, VariantStockHistoryComponent, InitialProductSetup, ProductStockEntryComponent, ProductDiscounts, BoxPresentationSection],
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.scss',
})
export class ProductDetail implements OnInit {

  product = signal<ProductResponse | null>(null);
  variantsKey = signal(0);
  stockHistoryKey = signal(0);
  stockEntryKey = signal(0);
  activeVariantCount = signal<number | null>(null);
  variantLoadError = signal(false);

  private productId = 0;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private productService: ProductService,
    private variantService: VariantService,
  ) {}

  ngOnInit(): void {
    this.productId = Number(this.route.snapshot.paramMap.get('id'));

    if (this.productId) {
      this.loadProduct();
      this.loadVariants();
    }
  }

  loadVariants(): void {
    this.variantLoadError.set(false);
    this.activeVariantCount.set(null);
    this.variantService.getByProductId(this.productId).subscribe({
      next: variants => {
        this.activeVariantCount.set(variants.length);
      },
      error: () => this.variantLoadError.set(true),
    });
  }

  onInitialSetupCompleted(result: InitialProductSetupResult): void {
    this.activeVariantCount.set(result.variantsCreated);
    this.variantsKey.update(v => v + 1);
    this.stockHistoryKey.update(v => v + 1);
  }

  onStockEntrySaved(): void {
    this.variantsKey.update(v => v + 1);
    this.stockHistoryKey.update(v => v + 1);
  }

  onBoxConfigSaved(): void {
    this.stockEntryKey.update(v => v + 1);
  }

  loadProduct(): void {
    this.productService.getById(this.productId).subscribe(
      res => {this.product.set(res)}
    )
  }

  goBack(): void {
    this.router.navigate(['/manager/products']);
  }

}
