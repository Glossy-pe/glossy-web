import { Injectable, computed, inject, signal } from '@angular/core';
import { EMPTY, Subject, Subscription, catchError, interval, switchMap } from 'rxjs';
import { CatalogPdfJob, ProductService } from './product.service';

@Injectable({
  providedIn: 'root',
})
export class CatalogPdfJobService {
  private readonly productService = inject(ProductService);

  readonly job = signal<CatalogPdfJob | null>(null);
  readonly bannerDismissed = signal(false);
  readonly cancelling = signal(false);

  readonly isRunning = computed(() => this.job()?.status === 'RUNNING');
  readonly showBanner = computed(() => {
    const j = this.job();
    if (!j || j.status === 'IDLE') return false;
    return !this.bannerDismissed();
  });

  readonly progressPercent = computed(() => {
    const j = this.job();
    if (!j || j.status !== 'RUNNING') return 0;
    const totalCats = j.total_categories ?? 0;
    const doneCats = j.completed_categories ?? 0;
    if (totalCats > 0 && doneCats > 0) {
      return Math.min(95, Math.round(30 + (doneCats / totalCats) * 65));
    }
    const totalImgs = j.total_images ?? 0;
    const doneImgs = j.downloaded_images ?? 0;
    if (totalImgs > 0) {
      return Math.min(30, Math.round((doneImgs / totalImgs) * 30));
    }
    return 8;
  });

  readonly finished$ = new Subject<CatalogPdfJob>();

  private pollSub: Subscription | null = null;
  private activeEnv: 'local' | 'prod' = 'prod';

  start(env: 'local' | 'prod', force = false, categories?: string[]): void {
    this.activeEnv = env;
    this.cancelling.set(false);
    this.bannerDismissed.set(false);
    this.job.set({
      env,
      status: 'RUNNING',
      phase: 'Iniciando generación en segundo plano...',
      completed_categories: 0,
      total_categories: categories?.length ?? 0,
      downloaded_images: 0,
      total_images: 0,
    });

    this.productService.generateCatalogPdf(env, force, categories).subscribe({
      next: (res) => {
        if (res.job) {
          this.job.set(res.job);
        }
        this.startPolling(env);
      },
      error: (err) => {
        this.stopPolling();
        this.job.set({
          env,
          status: 'FAILED',
          phase: 'No se pudo iniciar la generación',
          error: err?.error?.message || err?.message || 'Error al iniciar el worker del catálogo.',
        });
      },
    });
  }

  syncFromStatus(env: 'local' | 'prod', serverJob?: CatalogPdfJob | null): void {
    if (!serverJob || serverJob.status === 'IDLE') return;
    this.activeEnv = env;
    this.job.set(serverJob);
    if (serverJob.status === 'RUNNING') {
      this.bannerDismissed.set(false);
      this.startPolling(env);
    }
  }

  cancel(): void {
    const current = this.job();
    if (!current || current.status !== 'RUNNING' || this.cancelling()) return;
    this.cancelling.set(true);
    this.productService.cancelCatalogPdf(this.activeEnv).subscribe({
      next: (j) => {
        this.job.set(j);
        if (j.status !== 'RUNNING') {
          this.cancelling.set(false);
          this.stopPolling();
          this.finished$.next(j);
        }
      },
      error: () => {
        this.cancelling.set(false);
      },
    });
  }

  dismissBanner(): void {
    this.bannerDismissed.set(true);
  }

  clearJob(): void {
    this.stopPolling();
    this.cancelling.set(false);
    this.job.set(null);
    this.bannerDismissed.set(true);
  }

  private startPolling(env: 'local' | 'prod'): void {
    this.stopPolling();
    this.pollSub = interval(2500)
      .pipe(
        switchMap(() =>
          this.productService.getCatalogPdfJob(env).pipe(
            catchError(() => EMPTY),
          ),
        ),
      )
      .subscribe({
        next: (j) => {
          this.job.set(j);
          if (j.status !== 'RUNNING') {
            this.cancelling.set(false);
            this.stopPolling();
            this.bannerDismissed.set(false);
            this.finished$.next(j);
          }
        },
      });
  }

  private stopPolling(): void {
    if (this.pollSub) {
      this.pollSub.unsubscribe();
      this.pollSub = null;
    }
  }
}
