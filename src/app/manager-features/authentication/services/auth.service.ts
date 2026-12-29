import { Injectable, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

const ALLOWED_MANAGER_EMAILS = new Set([
  'ricardoyalico26@gmail.com',
  'rominagamarra615@gmail.com',
  'ricardo27@gmail.com',
]);

const MANAGER_GUEST_TOOLS_KEY = 'glossy-manager-guest-tools';

function isTokenExpired(accessToken: unknown): boolean {
  if (typeof accessToken !== 'string') return true;
  try {
    const payload = accessToken.split('.')[1];
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof claims.exp !== 'number' || claims.exp <= Math.floor(Date.now() / 1000);
  } catch {
    return true;
  }
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  // Signal para saber si está autenticado
  isAuthenticated = signal(false);
  currentUser = signal<any>(null);
  readonly managerGuestToolsEnabled = signal(this.readManagerGuestToolsPref());

  readonly isManager = computed(() => {
    this.currentUser();
    return this.isManagerSession();
  });

  readonly showManagerGuestTools = computed(
    () => this.isManager() && this.managerGuestToolsEnabled()
  );

  constructor(private router: Router, private http: HttpClient) {
    // Verificar si hay sesión guardada al iniciar
    this.checkAuth();
  }

  private checkAuth() {
    const user = localStorage.getItem('user');
    if (user) {
      try {
        const userData = JSON.parse(user);
        if (userData && userData.authenticated) {
          this.isAuthenticated.set(true);
          this.currentUser.set(userData);
        }
      } catch (e) {
        this.logout();
      }
    }
  }

  logout() {
    // Limpiar localStorage
    localStorage.removeItem('user');
    
    // Actualizar signals
    this.isAuthenticated.set(false);
    this.currentUser.set(null);
    
    // Redirigir a login
    this.router.navigate(['/manager/login']);
  }

  getUsername(): string {
    return this.currentUser()?.username || '';
  }

  isLoggedIn(): boolean {
    return this.isAuthenticated();
  }

  toggleManagerGuestTools(): void {
    this.managerGuestToolsEnabled.update(v => !v);
    try {
      localStorage.setItem(MANAGER_GUEST_TOOLS_KEY, String(this.managerGuestToolsEnabled()));
    } catch {
      /* almacenamiento no disponible: se ignora */
    }
  }

  private readManagerGuestToolsPref(): boolean {
    try {
      return localStorage.getItem(MANAGER_GUEST_TOOLS_KEY) !== 'false';
    } catch {
      return true;
    }
  }

  isManagerSession(): boolean {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem('user');
    if (!raw) return false;
    try {
      const userData = JSON.parse(raw);
      const roles = String(userData?.roles ?? '');
      const email = String(userData?.email ?? '').trim().toLowerCase();
      return Boolean(
        userData?.authenticated
        && !isTokenExpired(userData.accessToken)
        && (roles.includes('ROLE_MANAGER') || roles.includes('ROLE_ADMIN'))
        && ALLOWED_MANAGER_EMAILS.has(email)
      );
    } catch {
      return false;
    }
  }

  getProfile() {
    return this.http.get<ManagerProfile>(`${environment.apiOAuth2Server}/api/auth/profile`, {
      headers: this.authHeaders(),
    });
  }

  updateProfile(profile: Pick<ManagerProfile, 'name' | 'email'>) {
    return this.http.put<ManagerProfile>(`${environment.apiOAuth2Server}/api/auth/profile`, profile, {
      headers: this.authHeaders(),
    });
  }

  changePassword(currentPassword: string, newPassword: string) {
    return this.http.put<{ message: string }>(`${environment.apiOAuth2Server}/api/auth/password`, {
      currentPassword,
      newPassword,
    }, { headers: this.authHeaders() });
  }

  getRegisteredGuestCustomers() {
    return this.http.get<RegisteredGuestCustomer[]>(`${environment.apiOAuth2Server}/api/auth/manager/guest-customers`, {
      headers: this.authHeaders(),
    });
  }

  setProfile(profile: ManagerProfile): void {
    const user = { ...this.currentUser(), ...profile };
    this.currentUser.set(user);
    localStorage.setItem('user', JSON.stringify(user));
  }

  private authHeaders(): HttpHeaders {
    const accessToken = this.currentUser()?.accessToken;
    return new HttpHeaders(accessToken ? { Authorization: `Bearer ${accessToken}` } : {});
  }
}

export interface ManagerProfile {
  username: string;
  name: string;
  email: string;
}

export interface RegisteredGuestCustomer {
  username: string;
  name: string;
  email: string;
  phone: string;
  dni: string;
  address: string;
  cart: Array<{
    key: string;
    productId: number;
    productName: string;
    productSlug: string;
    variantId: number;
    toneName: string;
    price: number;
    quantity: number;
    imageUrl: string | null;
    audience: 'retail' | 'wholesale';
  }>;
}
