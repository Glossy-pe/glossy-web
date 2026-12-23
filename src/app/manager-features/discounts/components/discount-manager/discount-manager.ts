import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { finalize } from 'rxjs/operators';
import {
  DiscountCampaign,
  DiscountKind,
  DiscountValueType,
  ManagerDiscountService,
  SaveDiscountCampaignRequest,
} from '../../services/manager-discount.service';

@Component({
  selector: 'app-discount-manager',
  standalone: true,
  imports: [CommonModule, DatePipe, DecimalPipe],
  templateUrl: './discount-manager.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiscountManagerPage implements OnInit {
  private readonly discountService = inject(ManagerDiscountService);

  readonly campaigns = signal<DiscountCampaign[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly notice = signal('');
  readonly filterKind = signal<'ALL' | DiscountKind>('ALL');

  readonly showForm = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly busyId = signal<number | null>(null);
  readonly formError = signal('');

  readonly name = signal('');
  readonly kind = signal<DiscountKind>('WEB');
  readonly code = signal('');
  readonly discountType = signal<DiscountValueType>('PERCENT');
  readonly discountValue = signal<number>(10);
  readonly minOrderTotal = signal<number | null>(null);
  readonly maxUses = signal<number | null>(null);
  readonly startsAt = signal('');
  readonly endsAt = signal('');
  readonly active = signal(true);
  readonly terms = signal('');

  readonly filteredCampaigns = computed(() => {
    const f = this.filterKind();
    const list = this.campaigns();
    return f === 'ALL' ? list : list.filter(c => c.kind === f);
  });

  readonly activeAutoDiscount = computed(() => {
    const now = Date.now();
    const live = this.campaigns()
      .filter(c => (c.kind === 'GLOBAL' || c.kind === 'WEB') && c.active && c.discountType === 'PERCENT' && this.isWithinWindow(c, now))
      .sort((a, b) => b.discountValue - a.discountValue);
    return live[0] ?? null;
  });

  readonly liveCouponsCount = computed(() => {
    const now = Date.now();
    return this.campaigns().filter(c => c.kind === 'COUPON' && c.active && this.isWithinWindow(c, now)).length;
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.discountService
      .listAll()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: list => this.campaigns.set(list),
        error: err => this.error.set(err?.error?.message || 'No se pudieron cargar los descuentos.'),
      });
  }

  openCreate(presetKind: DiscountKind = 'WEB'): void {
    this.editingId.set(null);
    this.name.set('');
    this.kind.set(presetKind);
    this.code.set('');
    this.discountType.set('PERCENT');
    this.discountValue.set(10);
    this.minOrderTotal.set(null);
    this.maxUses.set(null);
    this.startsAt.set(this.toLocalInputValue(new Date()));
    this.endsAt.set('');
    this.active.set(true);
    this.terms.set('No acumulable con otras promociones ni precios por plantilla/pack. Se aplica sobre el precio regular base.');
    this.formError.set('');
    this.showForm.set(true);
  }

  openEdit(item: DiscountCampaign): void {
    this.editingId.set(item.id);
    this.name.set(item.name);
    this.kind.set(item.kind);
    this.code.set(item.code ?? '');
    this.discountType.set(item.discountType);
    this.discountValue.set(item.discountValue);
    this.minOrderTotal.set(item.minOrderTotal);
    this.maxUses.set(item.maxUses);
    this.startsAt.set(item.startsAt ? item.startsAt.slice(0, 16) : '');
    this.endsAt.set(item.endsAt ? item.endsAt.slice(0, 16) : '');
    this.active.set(item.active);
    this.terms.set(item.terms ?? '');
    this.formError.set('');
    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.formError.set('');
  }

  onKindChange(nextKind: DiscountKind): void {
    this.kind.set(nextKind);
    if (nextKind !== 'COUPON') {
      this.discountType.set('PERCENT');
    }
  }

  generateCouponCode(): void {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    this.code.set(`GLOSSY${suffix}`);
  }

  applyDurationPreset(hours: number | null): void {
    if (hours === null) {
      this.endsAt.set('');
      return;
    }
    const base = this.startsAt() ? new Date(this.startsAt()) : new Date();
    const start = Number.isNaN(base.getTime()) ? new Date() : base;
    if (!this.startsAt()) {
      this.startsAt.set(this.toLocalInputValue(start));
    }
    const end = new Date(start.getTime() + hours * 3600 * 1000);
    this.endsAt.set(this.toLocalInputValue(end));
  }

  save(): void {
    this.formError.set('');
    const payload: SaveDiscountCampaignRequest = {
      name: this.name().trim(),
      kind: this.kind(),
      code: this.kind() === 'COUPON' ? this.code().trim().toUpperCase() : null,
      discountType: this.kind() === 'COUPON' ? this.discountType() : 'PERCENT',
      discountValue: Number(this.discountValue()) || 0,
      minOrderTotal: this.kind() === 'COUPON' && this.minOrderTotal() ? Number(this.minOrderTotal()) : null,
      maxUses: this.kind() === 'COUPON' && this.maxUses() ? Math.floor(Number(this.maxUses())) : null,
      startsAt: this.startsAt() ? `${this.startsAt()}:00` : null,
      endsAt: this.endsAt() ? `${this.endsAt()}:00` : null,
      active: this.active(),
      terms: this.terms().trim() || null,
    };

    if (!payload.name) {
      this.formError.set('Ingresa un nombre para el descuento.');
      return;
    }
    if (payload.kind === 'COUPON' && (!payload.code || payload.code.length < 3)) {
      this.formError.set('El código del cupón debe tener al menos 3 caracteres.');
      return;
    }
    if (payload.discountValue <= 0) {
      this.formError.set('El valor del descuento debe ser mayor a 0.');
      return;
    }

    this.saving.set(true);
    this.notice.set('');
    const id = this.editingId();
    const req$ = id ? this.discountService.update(id, payload) : this.discountService.create(payload);
    req$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.showForm.set(false);
        this.notice.set(id ? 'Descuento actualizado correctamente.' : 'Descuento creado correctamente.');
        this.load();
      },
      error: err => this.formError.set(err?.error?.message || 'No se pudo guardar el descuento.'),
    });
  }

  toggle(item: DiscountCampaign): void {
    this.busyId.set(item.id);
    this.notice.set('');
    this.discountService
      .toggle(item.id)
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: updated => {
          this.campaigns.update(list => list.map(c => (c.id === updated.id ? updated : c)));
          this.notice.set(updated.active ? `«${updated.name}» activado.` : `«${updated.name}» pausado.`);
        },
        error: err => this.error.set(err?.error?.message || 'No se pudo cambiar el estado.'),
      });
  }

  remove(item: DiscountCampaign): void {
    if (!confirm(`¿Eliminar el descuento «${item.name}»?`)) return;
    this.busyId.set(item.id);
    this.notice.set('');
    this.discountService
      .delete(item.id)
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: () => {
          this.campaigns.update(list => list.filter(c => c.id !== item.id));
          this.notice.set(`«${item.name}» eliminado.`);
        },
        error: err => this.error.set(err?.error?.message || 'No se pudo eliminar el descuento.'),
      });
  }

  copyCode(code: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).then(() => {
        this.notice.set(`Código ${code} copiado al portapapeles.`);
      }).catch(() => {});
    }
  }

  statusOf(c: DiscountCampaign): { label: string; cls: string } {
    if (!c.active) return { label: 'Pausado', cls: 'bg-gray-100 text-gray-500' };
    const now = Date.now();
    if (c.startsAt && new Date(c.startsAt).getTime() > now) {
      return { label: 'Programado', cls: 'bg-amber-100 text-amber-800' };
    }
    if (c.endsAt && new Date(c.endsAt).getTime() < now) {
      return { label: 'Expirado', cls: 'bg-red-100 text-red-700' };
    }
    if (c.maxUses != null && c.usedCount >= c.maxUses) {
      return { label: 'Agotado', cls: 'bg-red-100 text-red-700' };
    }
    return { label: 'Vigente', cls: 'bg-emerald-100 text-emerald-700' };
  }

  kindLabel(kind: DiscountKind): string {
    if (kind === 'GLOBAL') return 'Global';
    if (kind === 'WEB') return 'Solo Web';
    return 'Cupón';
  }

  kindBadgeClass(kind: DiscountKind): string {
    if (kind === 'GLOBAL') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (kind === 'WEB') return 'bg-pink-50 text-pink-700 border-pink-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }

  private isWithinWindow(c: DiscountCampaign, now: number): boolean {
    if (c.startsAt && new Date(c.startsAt).getTime() > now) return false;
    if (c.endsAt && new Date(c.endsAt).getTime() < now) return false;
    if (c.maxUses != null && c.usedCount >= c.maxUses) return false;
    return true;
  }

  private toLocalInputValue(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}
