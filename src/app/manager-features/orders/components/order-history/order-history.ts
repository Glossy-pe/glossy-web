import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { OrderHistoryEvent } from '../../models/order-history-event.model';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-order-history',
  imports: [DatePipe, RouterLink],
  templateUrl: './order-history.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderHistory {
  orderId = input.required<number>();
  isOpen = signal(false);
  loaded = signal(false);
  events = signal<OrderHistoryEvent[]>([]);
  loading = signal(false);
  error = signal('');

  constructor(private readonly orderService: OrderService) {
    effect(() => {
      const id = this.orderId();
      this.events.set([]);
      this.loaded.set(false);
      this.error.set('');
      if (this.isOpen() && id) {
        this.load(id);
      }
    });
  }

  onToggle(open: boolean): void {
    this.isOpen.set(open);
    if (open && !this.loaded() && !this.loading()) {
      this.load(this.orderId());
    }
  }

  load(orderId: number): void {
    this.loading.set(true);
    this.error.set('');
    this.orderService.getHistory(orderId).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (events) => {
        this.events.set(events);
        this.loaded.set(true);
      },
      error: (err) => this.error.set(err?.error?.message ?? 'No se pudo cargar el historial.'),
    });
  }

  shortProductName(name: string | null | undefined): string {
    if (!name) return '';
    const trimmed = name.trim();
    return trimmed.length > 36 ? trimmed.slice(0, 35) + '…' : trimmed;
  }

  title(type: string): string {
    const labels: Record<string, string> = {
      ORDER_CREATED: 'Pedido creado',
      STATUS_CHANGED: 'Estado de la orden actualizado',
      ORDER_UPDATED: 'Datos de la orden modificados',
      ORDER_DELETED: 'Orden eliminada',
      ITEM_ADDED: 'Producto agregado',
      ITEM_REMOVED: 'Producto eliminado',
      ITEM_UPDATED: 'Producto o cantidad modificados',
      PAYMENT_UPDATED: 'Pago registrado o actualizado',
      PACKING_UPDATED: 'Estado de empaque actualizado',
    };
    return labels[type] ?? 'Cambio registrado';
  }
}
