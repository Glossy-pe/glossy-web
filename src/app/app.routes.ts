import { Routes } from '@angular/router';
import { authGuard } from './manager-features/authentication/guards/auth.guard';
import { customerGuard } from './public-features/account/guards/customer.guard';
import { PRODUCT_VIEW_CONFIG, WHOLESALE_VIEW } from './public-features/products/config/product-view.config';

export const routes: Routes = [
  // Rutas admin con layout y guard
  {
    path: 'manager',
    canActivate: [authGuard],          // ← descomenta cuando lo implementes
    loadComponent: () => import('./layout/manager-layout/manager-layout').then(m => m.ManagerLayout),
    children: [
      { path: '', redirectTo: 'products', pathMatch: 'full' },
      {
        path: 'products',
        loadComponent: () => import('./manager-features/products/components/product-list/product-list').then(m => m.ProductList)
      },
      {
        path: 'products/create',          // usa solo ProductDetail para crear un producto
        loadComponent: () => import('./manager-features/products/components/product-detail/product-detail').then(m => m.ProductDetail)
      },
      {
        path: 'products/:id',
        loadComponent: () => import('./manager-features/products/components/product-detail/product-detail').then(m => m.ProductDetail)
      },
      {
        path: 'products/:id/edit',
        loadComponent: () => import('./manager-features/products/components/product-detail/product-detail').then(m => m.ProductDetail)
      },
      {
        path: 'products/:id/variants/new',
        loadComponent: () => import('./manager-features/variants/components/variant-form/variant-form').then(m => m.VariantForm)
      },
      {
        path: 'products/:id/variants/:variantId',
        loadComponent: () => import('./manager-features/variants/components/variant-detail/variant-detail').then(m => m.VariantDetail)
      },
      {
        path: 'products/:id/variants/:variantId/edit',
        loadComponent: () => import('./manager-features/variants/components/variant-form/variant-form').then(m => m.VariantForm)
      },
      {
        path: 'orders',
        loadComponent: () => import('./manager-features/orders/components/order-list/order-list').then(m => m.OrderList)
      },
      {
        path: 'orders/create',          // estático antes que :id
        loadComponent: () => import('./manager-features/orders/components/order-form/order-form').then(m => m.OrderForm)
      },
      {
        path: 'orders/:id',
        loadComponent: () => import('./manager-features/orders/components/order-detail/order-detail').then(m => m.OrderDetail)
      },
      {
        path: 'orders/:id/edit',
        loadComponent: () => import('./manager-features/orders/components/order-form/order-form').then(m => m.OrderForm)
      },
      {
        path: 'orders/:id/order-items',          // estático antes que :id
        loadComponent: () => import('./manager-features/order-items/components/order-item-list/order-item-list').then(m => m.OrderItemList)
      },
      {
        path: 'order-calendar',          // estático antes que :id
        loadComponent: () => import('./manager-features/orders/components/order-calendar/order-calendar').then(m => m.OrderCalendar)
      },
      {
        path: 'purchases/box',
        loadComponent: () => import('./manager-features/purchases/components/purchase-box-form/purchase-box-form').then(m => m.PurchaseBoxForm)
      },
      {
        path: 'purchases/unit',
        loadComponent: () => import('./manager-features/purchases/components/purchase-unit-form/purchase-unit-form').then(m => m.PurchaseUnitForm)
      },
      {
        path: 'kits',          // estático antes que :id
        loadComponent: () => import('./manager-features/kits/components/kit-list/kit-list').then(m => m.KitList)
      },
      {
        path: 'kits/:id',          // estático antes que :id
        loadComponent: () => import('./manager-features/kits/components/kit-detail/kit-detail').then(m => m.KitDetail)
      },
      {
        path: 'customers',
        loadComponent: () => import('./manager-features/customers/components/customer-list/customer-list').then(m => m.CustomerList)
      },
      {
        path: 'registered-customers',
        loadComponent: () => import('./manager-features/customers/components/registered-customer-list/registered-customer-list').then(m => m.RegisteredCustomerList)
      },
      {
        path: 'customers/:id',
        loadComponent: () => import('./manager-features/customers/components/customer-detail/customer-detail').then(m => m.CustomerDetail)
      },
      {
        path: 'brands',
        loadComponent: () => import('./manager-features/brands/components/brand-list/brand-list').then(m => m.BrandList)
      },
      {
        path: 'brands/:id',
        loadComponent: () => import('./manager-features/brands/components/brand-detail/brand-detail').then(m => m.BrandDetail)
      },
      {
        path: 'reviews',
        loadComponent: () => import('./manager-features/reviews/components/review-moderation/review-moderation').then(m => m.ReviewModerationComponent)
      },
      {
        path: 'profile',
        loadComponent: () => import('./manager-features/authentication/components/profile/profile').then(m => m.Profile)
      }

    ]
  },

  // Ruta login fuera del layout admin
  {
    path: 'manager/login',
    loadComponent: () => import('./manager-features/authentication/components/login/login').then(m => m.Login)
  },

  {
    path: 'guest',
    loadComponent: () => import('./layout/guest-layout/guest-layout')
      .then(m => m.GuestLayout),   // ← no NavBar
    children: [
      { path: 'login', data: { mode: 'login' }, loadComponent: () => import('./public-features/account/components/guest-auth/guest-auth').then(m => m.GuestAuth) },
      { path: 'register', data: { mode: 'register' }, loadComponent: () => import('./public-features/account/components/guest-auth/guest-auth').then(m => m.GuestAuth) },
      { path: 'profile', canActivate: [customerGuard], loadComponent: () => import('./public-features/account/components/guest-profile/guest-profile').then(m => m.GuestProfilePage) },
      {
        path: 'cart',
        loadComponent: () => import('./public-features/cart/components/cart-page/cart-page').then(m => m.CartPage),
      },
      {
        path: 'products',
        loadComponent: () => import('./public-features/products/components/product-list/product-list').then(m => m.ProductList),
      },
      {
        path: 'products/:id',
        loadComponent: () => import('./public-features/products/components/product-detail/product-detail').then(m => m.ProductDetail),
      },
      { path: 'adviento/:code', loadComponent: () => import('./public-features/campaigns/components/advent-calendar/advent-calendar').then(m => m.AdventCalendar) },
    ]
  },

{
  path: 'wholesaler',
  loadComponent: () => import('./layout/guest-layout/guest-layout').then(m => m.GuestLayout),
  providers: [{ provide: PRODUCT_VIEW_CONFIG, useValue: WHOLESALE_VIEW }],
  children: [
    { path: 'cart', loadComponent: () => import('./public-features/cart/components/cart-page/cart-page').then(m => m.CartPage) },
    { path: 'products', loadComponent: () => import('./public-features/products/components/product-list/product-list').then(m => m.ProductList) },
    { path: 'products/:id', loadComponent: () => import('./public-features/products/components/product-detail/product-detail').then(m => m.ProductDetail) },
  ]
},

  {
    path: 'orders/:token',
    loadComponent: () => import('./public-features/orders/components/order-detail/order-detail').then(m => m.OrderDetail)
  },
  { path: 'tracking-agencies', loadComponent: () => import('./public-features/tracking/components/agencies-map/agencies-map').then(m => m.AgenciesMap) },
  { path: 'makeup-test', loadComponent: () => import('./public-features/products/components/product-makeup-test/components/lipstick-try-on.component/lipstick-try-on.component').then(m => m.LipstickTryOnComponent) },
  { path: '**', redirectTo: 'guest/products' }
];
