import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { GuestAuthService } from '../services/guest-auth.service';

export const customerGuard: CanActivateFn = () => {
  const auth = inject(GuestAuthService);
  const router = inject(Router);
  if (auth.isAuthenticated()) return true;
  return router.createUrlTree(['/guest/login'], { queryParams: { returnUrl: '/guest/profile' } });
};
