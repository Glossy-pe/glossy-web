import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

export const managerAuthInterceptor: HttpInterceptorFn = (request, next) => {
  const managerApiPrefix = `${environment.apiUrl}/api/manager`;
  if (!request.url.startsWith(managerApiPrefix)) return next(request);

  try {
    const user = JSON.parse(localStorage.getItem('user') ?? 'null');
    const token = user?.accessToken;
    if (typeof token === 'string' && token.length > 0) {
      return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
    }
  } catch {
    // Invalid local session: the backend rejects manager requests without a valid token.
  }

  return next(request);
};
