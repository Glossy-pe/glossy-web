import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { CanActivateFn } from '@angular/router';

const allowedManagerEmails = new Set([
  'ricardoyalico26@gmail.com',
  'rominagamarra615@gmail.com',
  'ricardo27@gmail.com',
]);

function tokenIsExpired(accessToken: unknown): boolean {
  if (typeof accessToken !== 'string') return true;
  try {
    const payload = accessToken.split('.')[1];
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof claims.exp !== 'number' || claims.exp <= Math.floor(Date.now() / 1000);
  } catch {
    return true;
  }
}

export const authGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  
  // Verificar si existe un usuario en localStorage
  const user = localStorage.getItem('user');
  
  if (user) {
    try {
      const userData = JSON.parse(user);
      // Verificar que el usuario esté autenticado
      const roles = String(userData?.roles ?? '');
      const email = String(userData?.email ?? '').trim().toLowerCase();
      if (userData && userData.authenticated && !tokenIsExpired(userData.accessToken)
          && roles.includes('ROLE_MANAGER') && allowedManagerEmails.has(email)) {
        return true;
      }
      if (userData?.authenticated && tokenIsExpired(userData.accessToken)) localStorage.removeItem('user');
    } catch (e) {
      // Si hay error al parsear, limpiar localStorage
      localStorage.removeItem('user');
    }
  }
  
  // No autenticado, redirigir a login
  return router.createUrlTree(['/manager/login'], { queryParams: { returnUrl: state.url } });
};
