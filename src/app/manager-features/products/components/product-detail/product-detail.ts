import { ChangeDetectionStrategy, Component, computed, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductService } from '../../services/product.service';
import { ProductResponse } from '../../models/product-response.model';
import { VariantList } from '../../../variants/components/variant-list/variant-list';
import { ProductImagesList } from '../product-images-list/product-images-list';
import { ProductMainDetail } from '../product-main-detail/product-main-detail';
import { ProductOrders } from '../product-orders/product-orders';
import { VariantService } from '../../../variants/services/variant.service';
import { VariantResponse } from '../../../variants/models/variant-response';
import { InitialProductSetup, InitialProductSetupResult } from '../initial-product-setup/initial-product-setup';
import { ProductDiscounts } from '../product-discounts/product-discounts';
import { BoxPresentationSection } from '../../../purchases/components/box-presentation-section/box-presentation-section';

@Component({
  selector: 'app-product-detail',
  imports: [
    RouterLink,
    VariantList,
    ProductImagesList,
    ProductMainDetail,
    ProductOrders,
    InitialProductSetup,
    ProductDiscounts,
    BoxPresentationSection,
  ],
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductDetail implements OnInit {
  product = signal<ProductResponse | null>(null);
  variants = signal<VariantResponse[] | null>(null);
  variantsKey = signal(0);
  variantLoadError = signal(false);

  // Secciones colapsables: se montan bajo demanda al abrirlas
  templatesOpen = signal(false);
  discountsOpen = signal(false);
  ordersOpen = signal(false);

  activeVariantCount = computed(() => {
    const list = this.variants();
    return list === null ? null : list.length;
  });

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
    this.variants.set(null);
    this.variantService.getByProductId(this.productId).subscribe({
      next: (list) => this.variants.set(list),
      error: () => this.variantLoadError.set(true),
    });
  }

  onInitialSetupCompleted(_result: InitialProductSetupResult): void {
    this.loadVariants();
    this.variantsKey.update((v) => v + 1);
  }

  onVariantsChanged(): void {
    this.loadVariants();
  }

  loadProduct(): void {
    this.productService.getById(this.productId).subscribe((res) => {
      this.product.set(res);
    });
  }

  goBack(): void {
    this.router.navigate(['/manager/products']);
  }
}
