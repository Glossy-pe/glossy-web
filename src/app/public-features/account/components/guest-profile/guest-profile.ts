import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { GuestAuthService } from '../../services/guest-auth.service';
import { ProductReviewService } from '../../../products/services/product-review.service';
import { OrderService } from '../../../orders/services/order.service';
import { OrderResponseFull } from '../../../orders/models/order-response-full.model';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';
import { IMAGE_SIZES } from '../../../../../shared/utils/image-url';

export interface GroupedOrderItem {
  key: string;
  productName: string;
  toneName: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

@Component({
  selector: 'app-guest-profile',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, DecimalPipe, CfImagePipe],
  templateUrl: './guest-profile.html',
})
export class GuestProfilePage implements OnInit {
  readonly auth = inject(GuestAuthService);
  private readonly fb = inject(FormBuilder);
  private readonly reviewService = inject(ProductReviewService);
  private readonly orderService = inject(OrderService);

  readonly activeTab = signal<'orders' | 'profile'>('orders');
  readonly miniWidth = IMAGE_SIZES.mini;

  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly isChangingPassword = signal(false);
  readonly isUploadingAvatar = signal(false);
  readonly avatarUrl = signal('');
  readonly avatarSuccess = signal('');
  readonly error = signal('');
  readonly success = signal('');
  readonly passwordSuccess = signal('');

  readonly orders = signal<OrderResponseFull[]>([]);
  readonly isLoadingOrders = signal(false);
  readonly ordersError = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    dni: [''],
    address: [''],
  });

  readonly passwordForm = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', Validators.required],
  });

  ngOnInit(): void {
    const token = this.auth.currentUser()?.accessToken;
    if (token) {
      this.reviewService.getAvatar(token).subscribe({
        next: res => {
          this.avatarUrl.set(res.avatarUrl || '');
          if (res.avatarUrl) this.auth.updateLocalProfile({ avatarUrl: res.avatarUrl });
        },
        error: () => {},
      });
      this.loadOrders(token);
    }
    this.auth.getProfile().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: profile => {
        this.profileForm.patchValue(profile);
        this.auth.updateLocalProfile(profile);
      },
      error: () => this.error.set('No se pudo cargar tu perfil. Vuelve a iniciar sesión.'),
    });
  }

  loadOrders(token = this.auth.currentUser()?.accessToken): void {
    if (!token) return;
    this.isLoadingOrders.set(true);
    this.ordersError.set('');
    this.orderService
      .getMyOrders(token)
      .pipe(finalize(() => this.isLoadingOrders.set(false)))
      .subscribe({
        next: list => this.orders.set(list),
        error: err =>
          this.ordersError.set(
            err?.status === 401
              ? 'Tu sesión expiró. Cierra sesión y vuelve a ingresar.'
              : 'No se pudo cargar tu historial de pedidos.'
          ),
      });
  }

  groupedItems(order: OrderResponseFull): GroupedOrderItem[] {
    const map = new Map<string, GroupedOrderItem>();
    for (const item of order.items ?? []) {
      const unitPrice = Number(item.unitPrice ?? 0);
      const qty = Number(item.quantity ?? 1);
      const key = `${item.productVariantId}-${unitPrice}`;
      const existing = map.get(key);
      if (existing) {
        existing.quantity += qty;
        existing.subtotal += unitPrice * qty;
      } else {
        const variantImg = item.variant?.images?.find(i => i.url)?.url;
        const productImg = item.product?.images?.find(i => i.mainImage && i.url)?.url
          ?? item.product?.images?.find(i => i.url)?.url
          ?? null;
        map.set(key, {
          key,
          productName: item.product?.name ?? 'Producto',
          toneName: item.variant?.toneName ?? 'Estándar',
          imageUrl: variantImg ?? productImg,
          quantity: qty,
          unitPrice,
          subtotal: unitPrice * qty,
        });
      }
    }
    return [...map.values()];
  }

  totalUnits(order: OrderResponseFull): number {
    return (order.items ?? []).reduce((sum, item) => sum + Number(item.quantity ?? 0), 0);
  }

  isPublicLinkActive(order: OrderResponseFull): boolean {
    if (!order.publicToken) return false;
    if (!order.expiresAt) return false;
    return new Date(order.expiresAt).getTime() > Date.now();
  }

  onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const token = this.auth.currentUser()?.accessToken;
    if (!token) return;

    this.error.set('');
    this.avatarSuccess.set('');
    this.isUploadingAvatar.set(true);
    this.reviewService.uploadAvatar(file, token)
      .pipe(finalize(() => this.isUploadingAvatar.set(false)))
      .subscribe({
        next: res => {
          this.avatarUrl.set(res.avatarUrl);
          this.auth.updateLocalProfile({ avatarUrl: res.avatarUrl });
          this.avatarSuccess.set('Tu foto de perfil se actualizó.');
        },
        error: err => this.error.set(err?.error?.message || 'No se pudo subir la foto de perfil.'),
      });
  }

  initials(): string {
    const name = this.profileForm.getRawValue().name || this.auth.currentUser()?.name || 'U';
    return name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('');
  }

  saveProfile(): void {
    this.error.set('');
    this.success.set('');
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.isSaving.set(true);
    this.auth.updateProfile(this.profileForm.getRawValue())
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: profile => {
          this.auth.updateLocalProfile(profile);
          this.profileForm.patchValue(profile);
          this.success.set('Tus datos fueron actualizados.');
        },
        error: err => this.error.set(err.error?.message || 'No se pudieron guardar tus datos.'),
      });
  }

  changePassword(): void {
    this.error.set('');
    this.passwordSuccess.set('');
    const values = this.passwordForm.getRawValue();
    if (this.passwordForm.invalid || values.newPassword !== values.confirmPassword) {
      this.passwordForm.markAllAsTouched();
      if (values.newPassword !== values.confirmPassword) this.error.set('Las contraseñas nuevas no coinciden.');
      return;
    }
    this.isChangingPassword.set(true);
    this.auth.changePassword(values.currentPassword, values.newPassword)
      .pipe(finalize(() => this.isChangingPassword.set(false)))
      .subscribe({
        next: () => {
          this.passwordForm.reset();
          this.passwordSuccess.set('Tu contraseña fue actualizada.');
        },
        error: err => this.error.set(err.error?.message || 'No se pudo cambiar la contraseña.'),
      });
  }
}
