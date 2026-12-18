import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { CanActivateFn } from '@angular/router';

const allowedManagerEmails = new Set([
  'ricardoyalico26@gmail.com',
  'rominagamarra615@gmail.com',
]);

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
      if (userData && userData.authenticated && !roles.includes('ROLE_CUSTOMER') && allowedManagerEmails.has(email)) {
        return true;
      }
    } catch (e) {
      // Si hay error al parsear, limpiar localStorage
      localStorage.removeItem('user');
    }
  }
  
  // No autenticado, redirigir a login
  router.navigate(['/manager/login']);
  return false;
};
