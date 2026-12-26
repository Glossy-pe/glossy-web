import { HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { inject } from '@angular/core';
import { environment } from '../../../../environments/environment';

export const managerAuthInterceptor: HttpInterceptorFn = (request, next) => {
  const managerApiPrefix = `${environment.apiUrl}/api/manager`;
  const adminApiPrefix = `${environment.apiUrl}/api/admin`;
  if (!request.url.startsWith(managerApiPrefix) && !request.url.startsWith(adminApiPrefix)) return next(request);
  const router = inject(Router);
  let authorizedRequest = request;

  try {
    const user = JSON.parse(localStorage.getItem('user') ?? 'null');
    const token = user?.accessToken;
    if (typeof token === 'string' && token.length > 0) {
      authorizedRequest = request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
    }
  } catch {
    // Invalid local session: the backend rejects manager requests without a valid token.
  }

  return next(authorizedRequest).pipe(catchError(error => {
    if (error.status === 401 && localStorage.getItem('user')) {
      localStorage.removeItem('user');
      void router.navigate(['/manager/login'], { queryParams: { returnUrl: router.url } });
    }
    return throwError(() => error);
  }));
};
