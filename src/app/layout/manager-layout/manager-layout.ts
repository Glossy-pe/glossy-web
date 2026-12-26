import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, interval, of, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../manager-features/authentication/services/auth.service';
import { CatalogPdfJobService } from '../../manager-features/products/services/catalog-pdf-job.service';
import {
  ProductReviewItem,
  ProductReviewService,
} from '../../public-features/products/services/product-review.service';

@Component({
  selector: 'app-manager-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './manager-layout.html',
  styleUrls: ['./manager-layout.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManagerLayout implements OnInit {
  private readonly reviewService = inject(ProductReviewService);
  private readonly destroyRef = inject(DestroyRef);
  readonly catalogJob = inject(CatalogPdfJobService);

  sidebarOpen = signal(false);
  notificationsOpen = signal(false);
  pendingReviews = signal<ProductReviewItem[]>([]);

  constructor(readonly authService: AuthService) {}

  ngOnInit(): void {
    interval(60_000)
      .pipe(
        startWith(0),
        switchMap(() => this.reviewService.getManagerReviews('PENDING').pipe(catchError(() => of([] as ProductReviewItem[])))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => this.pendingReviews.set(list));
  }

  toggleSidebar(): void {
    this.notificationsOpen.set(false);
    this.sidebarOpen.update((open) => !open);
  }

  closeSidebar(): void {
    this.sidebarOpen.set(false);
  }

  toggleNotifications(): void {
    const next = !this.notificationsOpen();
    this.notificationsOpen.set(next);
    if (next) {
      this.reviewService
        .getManagerReviews('PENDING')
        .pipe(catchError(() => of([] as ProductReviewItem[])), takeUntilDestroyed(this.destroyRef))
        .subscribe((list) => this.pendingReviews.set(list));
    }
  }

  closeNotifications(): void {
    this.notificationsOpen.set(false);
  }

  closeAll(): void {
    this.sidebarOpen.set(false);
    this.notificationsOpen.set(false);
  }
}
