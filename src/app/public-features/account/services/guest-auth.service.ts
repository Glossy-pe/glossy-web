import { Injectable, computed, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { CartLine } from '../../cart/models/cart-line.model';

export interface GuestProfile {
  username: string;
  name: string;
  email: string;
  phone: string;
  dni: string;
  address: string;
  avatarUrl?: string;
}

interface GuestSession extends GuestProfile {
  authenticated: boolean;
  roles: string;
  accessToken: string;
}

@Injectable({ providedIn: 'root' })
export class GuestAuthService {
  private readonly storageKey = 'glossy-guest-user';
  readonly currentUser = signal<GuestSession | null>(this.readSession());
  readonly isAuthenticated = computed(() => !!this.currentUser()?.authenticated);

  constructor(private readonly http: HttpClient, private readonly router: Router) {}

  register(payload: { name: string; email: string; password: string; phone?: string; dni?: string; address?: string }) {
    return this.http.post<GuestSession>(`${environment.apiOAuth2Server}/api/auth/guest/register`, payload);
  }

  login(email: string, password: string) {
    return this.http.post<GuestSession>(`${environment.apiOAuth2Server}/api/auth/guest/login`, { email, password });
  }

  loginWithGoogle(credential: string) {
    return this.http.post<GuestSession>(`${environment.apiOAuth2Server}/api/auth/guest/google`, { credential });
  }

  acceptSession(session: GuestSession): void {
    this.currentUser.set(session);
    localStorage.setItem(this.storageKey, JSON.stringify(session));
  }

  getProfile() {
    return this.http.get<GuestProfile>(`${environment.apiOAuth2Server}/api/auth/guest/profile`, {
      headers: this.authHeaders(),
    });
  }

  updateProfile(profile: Omit<GuestProfile, 'username'>) {
    return this.http.put<GuestProfile>(`${environment.apiOAuth2Server}/api/auth/guest/profile`, profile, {
      headers: this.authHeaders(),
    });
  }

  updateLocalProfile(profile: Partial<GuestProfile>): void {
    const session = this.currentUser();
    if (!session) return;
    const updated = { ...session, ...profile };
    this.currentUser.set(updated);
    localStorage.setItem(this.storageKey, JSON.stringify(updated));
  }

  changePassword(currentPassword: string, newPassword: string) {
    return this.http.put<{ message: string }>(`${environment.apiOAuth2Server}/api/auth/guest/password`, {
      currentPassword,
      newPassword,
    }, { headers: this.authHeaders() });
  }

  getCart() {
    return this.http.get<CartLine[]>(`${environment.apiOAuth2Server}/api/auth/guest/cart`, {
      headers: this.authHeaders(),
    });
  }

  saveCart(lines: CartLine[]) {
    const payload = lines.map(({ stock: _stock, ...line }) => line);
    return this.http.put<CartLine[]>(`${environment.apiOAuth2Server}/api/auth/guest/cart`, payload, {
      headers: this.authHeaders(),
    });
  }

  logout(): void {
    localStorage.removeItem(this.storageKey);
    this.currentUser.set(null);
    this.router.navigate(['/guest/products']);
  }

  private authHeaders(): HttpHeaders {
    const token = this.currentUser()?.accessToken;
    return new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {});
  }

  private readSession(): GuestSession | null {
    try {
      const raw = localStorage.getItem(this.storageKey);
      const session = raw ? JSON.parse(raw) as GuestSession : null;
      return session?.authenticated && session.roles.includes('ROLE_CUSTOMER') ? session : null;
    } catch {
      return null;
    }
  }
}
