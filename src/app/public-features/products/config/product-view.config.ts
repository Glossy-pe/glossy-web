import { InjectionToken } from '@angular/core';

export type Audience = 'retail' | 'wholesale';

export interface ProductViewConfig {
  audience: Audience;
  basePath: string;
  productsPath: string;
  productBasePath: string;
  cartPath: string;
  title: string;
  showSearch: boolean;
  showSort: boolean;
  pageSize: number;
}

export const RETAIL_VIEW: ProductViewConfig = {
  audience: 'retail',
  basePath: '',
  productsPath: '/tienda',
  productBasePath: '/producto',
  cartPath: '/carrito',
  title: 'Tienda',
  showSearch: true,
  showSort: true,
  pageSize: 12,
};

export const WHOLESALE_VIEW: ProductViewConfig = {
  ...RETAIL_VIEW,
  audience: 'wholesale',
  basePath: '/mayoristas',
  productsPath: '/mayoristas',
  productBasePath: '/mayoristas/producto',
  cartPath: '/mayoristas/carrito',
  title: 'Mayoristas',
  showSearch: false,
  showSort: false,
  pageSize: 24,
};

export const PRODUCT_VIEW_CONFIG = new InjectionToken<ProductViewConfig>('PRODUCT_VIEW_CONFIG', {
  factory: () => RETAIL_VIEW,
});
