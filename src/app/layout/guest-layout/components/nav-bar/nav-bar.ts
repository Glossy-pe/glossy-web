import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRODUCT_VIEW_CONFIG } from '../../../../public-features/products/config/product-view.config';
import { CartService } from '../../../../public-features/cart/services/cart.service';
import { GuestAuthService } from '../../../../public-features/account/services/guest-auth.service';
import { AuthService } from '../../../../manager-features/authentication/services/auth.service';
import { CfImagePipe } from '../../../../../shared/pipes/cf-image.pipe';

@Component({
  selector: 'app-nav-bar',
  imports: [RouterLink, CfImagePipe],
  templateUrl: './nav-bar.html',
  styleUrl: './nav-bar.scss',
})
export class NavBar {
  private readonly cart = inject(CartService);
  readonly guestAuth = inject(GuestAuthService);
  readonly authService = inject(AuthService);
  private readonly viewConfig = inject(PRODUCT_VIEW_CONFIG);
  readonly cartCount = computed(() => this.cart.forAudience(this.viewConfig.audience)
    .reduce((sum, line) => sum + line.quantity, 0));
  readonly cartLink = ['/carrito'];
}
