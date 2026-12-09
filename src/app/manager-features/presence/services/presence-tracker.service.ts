import { inject, Injectable, PLATFORM_ID } from '@angular/core';

import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PresenceTrackerService {
  private router = inject(Router);
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly baseUrl = `${environment.apiUrl}/api/presence`;
  private readonly INTERVAL_MS = 30_000;
  private readonly STORAGE_KEY = 'glossy_visitor_id';

  private visitorId = '';
  private started = false;

  start(): void {
    if (this.started || !this.isBrowser) return;
    this.started = true;
    this.visitorId = this.getOrCreateId();

    // Ping exacto en cada navegación
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => this.send('ping'));

    // Heartbeat cada 30 s, solo con la pestaña visible
    setInterval(() => {
      if (document.visibilityState === 'visible') this.send('ping');
    }, this.INTERVAL_MS);

    // Al volver a la pestaña, cuenta al instante
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.send('ping');
    });

    // Al cerrar, lo quita del conteo sin esperar el TTL
    window.addEventListener('pagehide', () => this.send('leave'));
  }

  private send(action: 'ping' | 'leave'): void {
    const path = this.router.url.split(/[?#]/)[0];
    if (path.startsWith('/manager')) return; // el admin no cuenta

    fetch(`${this.baseUrl}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: this.visitorId, path }),
      keepalive: true,
    }).catch(() => { /* el monitor nunca debe romper la app */ });
  }

  private getOrCreateId(): string {
    try {
      let id = localStorage.getItem(this.STORAGE_KEY);
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(this.STORAGE_KEY, id);
      }
      return id;
    } catch {
      return crypto.randomUUID(); // localStorage bloqueado: ID solo para esta sesión
    }
  }
}
