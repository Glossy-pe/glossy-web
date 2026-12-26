import { Routes } from '@angular/router';
import { authGuard } from './manager-features/authentication/guards/auth.guard';
import { customerGuard } from './public-features/account/guards/customer.guard';

export const routes: Routes = [
  // Rutas manager con layout y guard
  {
    path: 'manager',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/manager-layout/manager-layout').then(m => m.ManagerLayout),
    children: [
      { path: '', redirectTo: 'products', pathMatch: 'full' },
      {
        path: 'products',
        loadComponent: () => import('./manager-features/products/components/product-list/product-list').then(m => m.ProductList)
      },
      {
        path: 'products/create',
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
        path: 'orders/create',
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
        path: 'orders/:id/order-items',
        loadComponent: () => import('./manager-features/order-items/components/order-item-list/order-item-list').then(m => m.OrderItemList)
      },
      {
        path: 'order-calendar',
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
        path: 'kits',
        loadComponent: () => import('./manager-features/kits/components/kit-list/kit-list').then(m => m.KitList)
      },
      {
        path: 'kits/:id',
        loadComponent: () => import('./manager-features/kits/components/kit-detail/kit-detail').then(m => m.KitDetail)
      },
      {
        path: 'discounts',
        loadComponent: () => import('./manager-features/discounts/components/discount-manager/discount-manager').then(m => m.DiscountManagerPage)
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
        path: 'categories',
        loadComponent: () => import('./manager-features/category/components/category-list/category-list').then(m => m.CategoryList)
      },
      {
        path: 'reviews',
        loadComponent: () => import('./manager-features/reviews/components/review-moderation/review-moderation').then(m => m.ReviewModerationComponent)
      },
      {
        path: 'shalom',
        loadComponent: () => import('./manager-features/shalom/components/shalom-dashboard/shalom-dashboard').then(m => m.ShalomDashboard)
      },
      {
        path: 'profile',
        loadComponent: () => import('./manager-features/authentication/components/profile/profile').then(m => m.Profile)
      }
    ]
  },

  // Rutas admin (mismas credenciales autorizadas que manager)
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/admin-layout/admin-layout').then(m => m.AdminLayout),
    children: [
      { path: '', redirectTo: 'products', pathMatch: 'full' },
      {
        path: 'products',
        loadComponent: () => import('./admin-features/products/components/admin-product-list/admin-product-list').then(m => m.AdminProductList)
      }
    ]
  },

  {
    path: 'manager/login',
    loadComponent: () => import('./manager-features/authentication/components/login/login').then(m => m.Login)
  },

  // Tienda pública (URLs limpias de ecommerce)
  {
    path: '',
    loadComponent: () => import('./layout/guest-layout/guest-layout').then(m => m.GuestLayout),
    children: [
      { path: '', redirectTo: 'tienda', pathMatch: 'full' },
      {
        path: 'tienda',
        loadComponent: () => import('./public-features/products/components/product-list/product-list').then(m => m.ProductList),
      },
      {
        path: 'producto/:id',
        loadComponent: () => import('./public-features/products/components/product-detail/product-detail').then(m => m.ProductDetail),
      },
      {
        path: 'carrito',
        loadComponent: () => import('./public-features/cart/components/cart-page/cart-page').then(m => m.CartPage),
      },
      {
        path: 'ingresar',
        data: { mode: 'login' },
        loadComponent: () => import('./public-features/account/components/guest-auth/guest-auth').then(m => m.GuestAuth),
      },
      {
        path: 'registro',
        data: { mode: 'register' },
        loadComponent: () => import('./public-features/account/components/guest-auth/guest-auth').then(m => m.GuestAuth),
      },
      {
        path: 'cuenta',
        canActivate: [customerGuard],
        loadComponent: () => import('./public-features/account/components/guest-profile/guest-profile').then(m => m.GuestProfilePage),
      },
      {
        path: 'adviento/:code',
        loadComponent: () => import('./public-features/campaigns/components/advent-calendar/advent-calendar').then(m => m.AdventCalendar),
      },
      {
        path: 'terminos',
        data: { page: 'terminos' },
        loadComponent: () => import('./public-features/legal/components/legal-page/legal-page').then(m => m.LegalPage),
      },
      {
        path: 'privacidad',
        data: { page: 'privacidad' },
        loadComponent: () => import('./public-features/legal/components/legal-page/legal-page').then(m => m.LegalPage),
      },
      {
        path: 'cookies',
        data: { page: 'cookies' },
        loadComponent: () => import('./public-features/legal/components/legal-page/legal-page').then(m => m.LegalPage),
      },
      {
        path: 'devoluciones',
        data: { page: 'devoluciones' },
        loadComponent: () => import('./public-features/legal/components/legal-page/legal-page').then(m => m.LegalPage),
      },
      {
        path: 'contacto',
        data: { page: 'contacto' },
        loadComponent: () => import('./public-features/legal/components/legal-page/legal-page').then(m => m.LegalPage),
      },
    ],
  },

  // Rutas públicas directas (nuevas + compatibilidad con enlaces antiguos)
  {
    path: 'pedido/:token',
    loadComponent: () => import('./public-features/orders/components/order-detail/order-detail').then(m => m.OrderDetail),
  },
  {
    path: 'orders/:token',
    loadComponent: () => import('./public-features/orders/components/order-detail/order-detail').then(m => m.OrderDetail),
  },
  {
    path: 'agencias',
    loadComponent: () => import('./public-features/tracking/components/agencies-map/agencies-map').then(m => m.AgenciesMap),
  },
  {
    path: 'tracking-agencies',
    redirectTo: 'agencias',
    pathMatch: 'full',
  },

  // Redirecciones de compatibilidad para enlaces anteriores (/guest/*)
  { path: 'guest/products', redirectTo: 'tienda', pathMatch: 'full' },
  { path: 'guest/products/:id', redirectTo: 'producto/:id', pathMatch: 'full' },
  { path: 'guest/cart', redirectTo: 'carrito', pathMatch: 'full' },
  { path: 'guest/login', redirectTo: 'ingresar', pathMatch: 'full' },
  { path: 'guest/register', redirectTo: 'registro', pathMatch: 'full' },
  { path: 'guest/profile', redirectTo: 'cuenta', pathMatch: 'full' },
  { path: 'guest/adviento/:code', redirectTo: 'adviento/:code', pathMatch: 'full' },

  { path: '**', redirectTo: 'tienda' },
];
