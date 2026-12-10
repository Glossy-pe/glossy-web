import { InjectionToken } from '@angular/core';

export type Audience = 'retail' | 'wholesale';

export interface ProductViewConfig {
  audience: Audience;
  basePath: string;
  title: string;
  showSearch: boolean;
  showSort: boolean;
  pageSize: number;
}

export const RETAIL_VIEW: ProductViewConfig = {
  audience: 'retail', basePath: '/guest', title: 'Productos',
  showSearch: true, showSort: true, pageSize: 12,
};

export const WHOLESALE_VIEW: ProductViewConfig = {
  ...RETAIL_VIEW,
  audience: 'wholesale', basePath: '/wholesaler', title: 'Mayoristas',
  showSearch: false, showSort: false, pageSize: 24,
};

export const PRODUCT_VIEW_CONFIG = new InjectionToken<ProductViewConfig>('PRODUCT_VIEW_CONFIG', {
  factory: () => RETAIL_VIEW,
});