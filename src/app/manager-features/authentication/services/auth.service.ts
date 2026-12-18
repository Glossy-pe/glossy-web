import { Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  // Signal para saber si está autenticado
  isAuthenticated = signal(false);
  currentUser = signal<any>(null);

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
