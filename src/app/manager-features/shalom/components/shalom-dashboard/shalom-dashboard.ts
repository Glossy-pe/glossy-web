import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ShalomPerPage,
  ShalomScope,
  ShalomSessionStatus,
  ShalomShipment,
  ShalomShipmentDetailResponse,
} from '../../models/shalom.model';
import { ShalomService } from '../../services/shalom.service';
import { openShalomGuidesPdf } from '../../utils/shalom-labels-pdf.util';

type ShalomTab = 'shipments' | 'pending';

const PICKUP_CODE_STORAGE_KEY = 'shalom_pickup_code';

@Component({
  selector: 'app-shalom-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './shalom-dashboard.html',
  styleUrls: ['./shalom-dashboard.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShalomDashboard implements OnInit {
  private readonly shalomService = inject(ShalomService);
  private readonly destroyRef = inject(DestroyRef);

  // Session state
  session = signal<ShalomSessionStatus | null>(null);
  sessionLoading = signal(false);

  // Session update modal
  sessionModalOpen = signal(false);
  rawSessionInput = signal('');
  savingSession = signal(false);
  sessionModalError = signal<string | null>(null);

  // Tabs & filters
  activeTab = signal<ShalomTab>('shipments');
  fromDate = signal(this.isoDateOffset(0));
  toDate = signal(this.isoDateOffset(0));
  scope = signal<ShalomScope>('all');
  orderNumber = signal('');
  pickupCode = signal(this.loadSavedPickupCode());

  // Table state
  items = signal<ShalomShipment[]>([]);
  loadingTable = signal(false);
  tableStatus = signal('');
  tableError = signal<string | null>(null);

  // Pending selection & PDF print
  selectedKeys = signal<Set<string>>(new Set());
  perPage = signal<ShalomPerPage>(6);

  // Receipt tracking
  copiedReceiptIds = signal<Set<string>>(new Set());
  downloadingReceiptIds = signal<Set<string>>(new Set());

  // Detail modal
  detailModalOpen = signal(false);
  detailLoading = signal(false);
  detailData = signal<ShalomShipmentDetailResponse | null>(null);
  showRawJson = signal(false);

  // Toast
  toastMessage = signal<string | null>(null);
  toastIsError = signal(false);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  readonly selectedCount = computed(() => this.selectedKeys().size);
  readonly allSelected = computed(() => {
    const list = this.items();
    return list.length > 0 && this.selectedKeys().size === list.length;
  });
  readonly someSelected = computed(() => {
    const count = this.selectedKeys().size;
    return count > 0 && count < this.items().length;
  });

  readonly remainingMinutes = computed(() => {
    const secs = this.session()?.remainingSeconds;
    if (secs === null || secs === undefined) return null;
    return Math.floor(secs / 60);
  });

  readonly detailOseId = computed(() => {
    const s = this.detailData()?.shipment;
    if (!s) return null;
    const raw = s.serviceOrderIdEmpresarial ?? s.id;
    return raw !== undefined && raw !== null && String(raw).trim() !== '' ? String(raw) : null;
  });

  readonly detailJson = computed(() => {
    const s = this.detailData()?.shipment;
    return s ? JSON.stringify(s, null, 2) : '';
  });

  ngOnInit(): void {
    this.refreshSession(true);
  }

  refreshSession(loadDataOnAuth = false): void {
    this.sessionLoading.set(true);
    this.shalomService
      .getSessionStatus()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => {
          this.session.set(status);
          this.sessionLoading.set(false);
          if (loadDataOnAuth && status.authenticated) {
            if (this.activeTab() === 'shipments') {
              this.loadShipments();
            } else {
              this.loadPending();
            }
          }
        },
        error: (err) => {
          this.sessionLoading.set(false);
          this.showToast(this.extractErrorMessage(err, 'No se pudo verificar la sesión de Shalom.'), true);
        },
      });
  }

  openSessionModal(): void {
    this.sessionModalError.set(null);
    this.rawSessionInput.set('');
    this.sessionModalOpen.set(true);
  }

  closeSessionModal(): void {
    this.sessionModalOpen.set(false);
    this.sessionModalError.set(null);
  }

  saveRawSession(): void {
    const raw = this.rawSessionInput().trim();
    if (!raw) {
      this.sessionModalError.set('Pega el Copy as cURL, el header Cookie o el JSON de sesión.');
      return;
    }

    this.savingSession.set(true);
    this.sessionModalError.set(null);

    this.shalomService
      .saveSessionRaw(raw)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => {
          this.savingSession.set(false);
          this.session.set(status);
          if (status.authenticated) {
            this.closeSessionModal();
            this.showToast(
              `Sesión Shalom conectada (${status.user?.name || status.user?.email || 'OK'})`,
            );
            if (this.activeTab() === 'shipments') {
              this.loadShipments();
            } else {
              this.loadPending();
            }
          } else {
            this.sessionModalError.set(
              'Las cookies se guardaron pero Shalom rechazó la autenticación (sesión expirada o incompleta). Inicia sesión de nuevo en pro.shalom.pe y vuelve a copiar.',
            );
          }
        },
        error: (err) => {
          this.savingSession.set(false);
          this.sessionModalError.set(
            this.extractErrorMessage(err, 'Error al guardar la sesión de Shalom.'),
          );
        },
      });
  }

  clearSavedSession(): void {
    this.shalomService
      .clearSession()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.session.set({
            authenticated: false,
            exists: false,
            expiresAt: null,
            remainingSeconds: null,
            updatedAt: null,
            user: null,
          });
          this.items.set([]);
          this.tableStatus.set('');
          this.closeSessionModal();
          this.showToast('Sesión de Shalom eliminada.');
        },
        error: (err) => {
          this.showToast(this.extractErrorMessage(err, 'No se pudo limpiar la sesión.'), true);
        },
      });
  }

  switchTab(tab: ShalomTab): void {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
    this.selectedKeys.set(new Set());
    this.tableError.set(null);
    if (tab === 'shipments') {
      this.loadShipments();
    } else {
      this.loadPending();
    }
  }

  setQuickRange(daysAgo: 0 | 1 | 7): void {
    if (daysAgo === 7) {
      this.fromDate.set(this.isoDateOffset(7));
      this.toDate.set(this.isoDateOffset(0));
    } else {
      const target = this.isoDateOffset(daysAgo);
      this.fromDate.set(target);
      this.toDate.set(target);
    }
    this.loadShipments();
  }

  onPickupCodeChange(value: string): void {
    this.pickupCode.set(value);
    try {
      localStorage.setItem(PICKUP_CODE_STORAGE_KEY, value);
    } catch {
      // ignore storage errors
    }
  }

  onPerPageChange(value: number | string): void {
    const num = Number(value);
    if (num === 4 || num === 6 || num === 8 || num === 10) {
      this.perPage.set(num);
    }
  }

  loadShipments(): void {
    this.loadingTable.set(true);
    this.tableError.set(null);
    this.tableStatus.set('Consultando envíos...');

    this.shalomService
      .listShipments({
        fromDate: this.fromDate() || undefined,
        toDate: this.toDate() || undefined,
        scope: this.scope(),
        orderNumber: this.orderNumber() || undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.loadingTable.set(false);
          this.items.set(res.items ?? []);
          this.tableStatus.set(
            `${res.count} envío(s) encontrados. Haz clic en una fila para ver el detalle completo.`,
          );
        },
        error: (err) => {
          this.loadingTable.set(false);
          this.items.set([]);
          this.tableStatus.set('');
          const msg = this.extractErrorMessage(err, 'Error al consultar envíos de Shalom.');
          this.tableError.set(msg);
          if (err instanceof HttpErrorResponse && err.status === 401) {
            this.refreshSession(false);
          }
        },
      });
  }

  loadPending(): void {
    this.loadingTable.set(true);
    this.tableError.set(null);
    this.selectedKeys.set(new Set());
    this.tableStatus.set('Consultando envíos pendientes...');

    this.shalomService
      .listPendingShipments(1)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.loadingTable.set(false);
          this.items.set(res.items ?? []);
          this.tableStatus.set(`${res.count} envío(s) pendientes de aprobación.`);
        },
        error: (err) => {
          this.loadingTable.set(false);
          this.items.set([]);
          this.tableStatus.set('');
          const msg = this.extractErrorMessage(err, 'Error al consultar pendientes de Shalom.');
          this.tableError.set(msg);
          if (err instanceof HttpErrorResponse && err.status === 401) {
            this.refreshSession(false);
          }
        },
      });
  }

  itemKey(item: ShalomShipment, index: number): string {
    return String(item.serviceOrderIdEmpresarial ?? item.id ?? index);
  }

  itemOseId(item: ShalomShipment): string {
    const raw = item.serviceOrderIdEmpresarial ?? item.id;
    return raw !== undefined && raw !== null ? String(raw) : '';
  }

  itemGuide(item: ShalomShipment): string {
    const parts = [item.series, item.guideNumber].filter(Boolean);
    return parts.length ? parts.join('-') : this.itemOseId(item);
  }

  isRowSelected(item: ShalomShipment, index: number): boolean {
    return this.selectedKeys().has(this.itemKey(item, index));
  }

  toggleRowSelection(item: ShalomShipment, index: number, checked: boolean): void {
    const key = this.itemKey(item, index);
    this.selectedKeys.update((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  toggleSelectAll(checked: boolean): void {
    if (!checked) {
      this.selectedKeys.set(new Set());
      return;
    }
    const all = new Set<string>();
    this.items().forEach((it, idx) => all.add(this.itemKey(it, idx)));
    this.selectedKeys.set(all);
  }

  generateGuidesPdf(): void {
    const keys = this.selectedKeys();
    const chosen = this.items().filter((it, idx) => keys.has(this.itemKey(it, idx)));
    if (!chosen.length) return;
    openShalomGuidesPdf(chosen, this.perPage());
    this.showToast(`PDF de ${chosen.length} rótulo(s) generado.`);
  }

  isCopied(oseId: string | null): boolean {
    return Boolean(oseId && this.copiedReceiptIds().has(oseId));
  }

  isDownloading(oseId: string | null): boolean {
    return Boolean(oseId && this.downloadingReceiptIds().has(oseId));
  }

  async sendClientReceipt(oseId: string | null, event?: Event): Promise<void> {
    event?.stopPropagation();
    if (!oseId) {
      this.showToast('No se encontró el ID de orden para el ticket.', true);
      return;
    }

    const code = this.pickupCode().trim() || '0126';
    const msg = `Hola buenas tardes 🤗, le comparto la boleta de envio, la clave de recojo es ${code} ✨🌸`;

    try {
      await this.copyText(msg);
    } catch {
      // Continue downloading PDF even if clipboard failed
    }

    this.downloadingReceiptIds.update((prev) => new Set(prev).add(oseId));

    this.shalomService
      .downloadTicketPdf(oseId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          this.downloadingReceiptIds.update((prev) => {
            const next = new Set(prev);
            next.delete(oseId);
            return next;
          });

          const blob = resp.body;
          if (!blob) {
            this.showToast('Texto copiado, pero el PDF llegó vacío.', true);
            return;
          }

          const cd = resp.headers.get('content-disposition') || '';
          const match = cd.match(/filename="?([^";]+)"?/i);
          const filename = match ? match[1] : `Ticket_OS_${oseId}.pdf`;

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);

          this.copiedReceiptIds.update((prev) => new Set(prev).add(oseId));
          this.showToast(`Texto copiado y ticket descargado (${filename})`);
        },
        error: (err) => {
          this.downloadingReceiptIds.update((prev) => {
            const next = new Set(prev);
            next.delete(oseId);
            return next;
          });
          this.showToast(
            this.extractErrorMessage(err, 'Texto copiado, pero falló la descarga del ticket.'),
            true,
          );
        },
      });
  }

  openDetail(item: ShalomShipment): void {
    const identifier = this.itemGuide(item);
    if (!identifier) return;

    this.detailModalOpen.set(true);
    this.detailLoading.set(true);
    this.showRawJson.set(false);
    this.detailData.set({
      source: item._source ?? (this.activeTab() === 'pending' ? 'pending' : 'tracking'),
      shipment: item,
    });

    this.shalomService
      .getShipmentDetail(identifier)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.detailLoading.set(false);
          this.detailData.set(res);
        },
        error: () => {
          // Keep the row data we already displayed
          this.detailLoading.set(false);
        },
      });
  }

  closeDetail(): void {
    this.detailModalOpen.set(false);
  }

  closeAllModals(): void {
    this.detailModalOpen.set(false);
    this.sessionModalOpen.set(false);
  }

  private showToast(msg: string, isError = false): void {
    this.toastMessage.set(msg);
    this.toastIsError.set(isError);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastMessage.set(null), 3800);
  }

  private async copyText(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }

  private isoDateOffset(daysAgo: number): string {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  private loadSavedPickupCode(): string {
    try {
      return localStorage.getItem(PICKUP_CODE_STORAGE_KEY) || '0126';
    } catch {
      return '0126';
    }
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error;
      if (typeof body === 'string' && body.trim()) return body.trim();
      if (body && typeof body === 'object') {
        const msg = body.message || body.detail || body.error;
        if (typeof msg === 'string' && msg.trim()) return msg.trim();
      }
      if (err.message) return err.message;
    }
    return fallback;
  }
}
