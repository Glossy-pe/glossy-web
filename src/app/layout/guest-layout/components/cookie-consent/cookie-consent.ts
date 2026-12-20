import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

const CONSENT_KEY = 'glossy-cookie-consent';

@Component({
  selector: 'app-cookie-consent',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <aside role="dialog" aria-label="Consentimiento de cookies"
        class="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-2xl border-2 border-[#FFDDE4] bg-white/95 p-4 shadow-[6px_6px_0px_#F0FAFF] backdrop-blur">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-xs leading-relaxed text-gray-600">
            Usamos cookies esenciales para guardar tu carrito y tu sesión.
            <a routerLink="/cookies" class="font-bold text-[#FF8DA1] underline hover:text-gray-800">
              Política de cookies
            </a>
          </p>
          <div class="flex shrink-0 items-center gap-2">
            <button type="button" (click)="decide('essential')"
              class="border border-[#FFDDE4] px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-gray-600 transition hover:border-[#FF8DA1] hover:text-[#FF8DA1]">
              Solo esenciales
            </button>
            <button type="button" (click)="decide('all')"
              class="bg-[#FF8DA1] px-4 py-1.5 text-[10px] font-black uppercase tracking-wider text-white transition hover:bg-gray-800">
              Aceptar
            </button>
          </div>
        </div>
      </aside>
    }
  `,
})
export class CookieConsent {
  readonly visible = signal<boolean>(this.shouldShow());

  decide(level: 'all' | 'essential'): void {
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify({ level, at: new Date().toISOString() }));
    } catch {}
    this.visible.set(false);
  }

  private shouldShow(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return !localStorage.getItem(CONSENT_KEY);
    } catch {
      return false;
    }
  }
}
