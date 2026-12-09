import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, forkJoin, switchMap, timer } from 'rxjs';
import { PresenceService } from '../../services/presence.service';
import { PresenceHistoryPoint, PresenceLive, PresenceTopPage } from '../../models/presence.model';

type Range = '1h' | '24h' | '7d' | '30d';

const RANGES: Record<Range, { label: string; ms: number; unit: 'minute' | 'hour' | 'day' }> = {
  '1h':  { label: '1 hora',   ms: 3_600_000,      unit: 'minute' },
  '24h': { label: '24 horas', ms: 86_400_000,     unit: 'hour' },
  '7d':  { label: '7 días',   ms: 7 * 86_400_000, unit: 'hour' },
  '30d': { label: '30 días',  ms: 30 * 86_400_000, unit: 'day' },
};

@Component({
  selector: 'app-presence-dashboard',
  imports: [],
  templateUrl: './presence-dashboard.html',
})
export class PresenceDashboard {
  private api = inject(PresenceService);

  readonly ranges = Object.entries(RANGES).map(([key, v]) => ({ key: key as Range, label: v.label }));

  live = signal<PresenceLive | null>(null);
  history = signal<PresenceHistoryPoint[]>([]);
  topPages = signal<PresenceTopPage[]>([]);
  range = signal<Range>('24h');
  error = signal(false);

  // URLs con gente ahora mismo, de mayor a menor
  livePages = computed(() =>
    Object.entries(this.live()?.byPath ?? {})
      .map(([path, users]) => ({ path, users }))
      .sort((a, b) => b.users - a.users)
  );

  maxPeak = computed(() => Math.max(1, ...this.history().map(h => h.peak)));
  historyPeak = computed(() => Math.max(0, ...this.history().map(h => h.peak)));

  constructor() {
    // En vivo: polling cada 10 s
    timer(0, 10_000).pipe(
      switchMap(() => this.api.live().pipe(
        catchError(() => { this.error.set(true); return EMPTY; })
      )),
      takeUntilDestroyed(),
    ).subscribe(l => { this.live.set(l); this.error.set(false); });

    // Historial y top: se recargan al cambiar el rango y cada minuto
    toObservable(this.range).pipe(
      switchMap(r => timer(0, 60_000).pipe(
        switchMap(() => {
          const { ms, unit } = RANGES[r];
          const to = new Date();
          const from = new Date(to.getTime() - ms);
          return forkJoin({
            history: this.api.history(from.toISOString(), to.toISOString(), unit),
            top: this.api.topPages(from.toISOString(), to.toISOString(), 10),
          }).pipe(catchError(() => EMPTY));
        })
      )),
      takeUntilDestroyed(),
    ).subscribe(({ history, top }) => {
      this.history.set(history);
      this.topPages.set(top);
    });
  }

  setRange(r: Range) { this.range.set(r); }

  barHeight(peak: number): number {
    return Math.max(4, Math.round((peak / this.maxPeak()) * 100));
  }

  label(bucket: string): string {
    const unit = RANGES[this.range()].unit;
    return new Date(bucket).toLocaleString('es-PE', {
      timeZone: 'America/Lima',
      ...(unit === 'day'
        ? { day: '2-digit', month: 'short' }
        : { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
    });
  }
}