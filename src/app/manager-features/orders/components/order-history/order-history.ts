import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, input, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { OrderHistoryEvent } from '../../models/order-history-event.model';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-order-history',
  imports: [CommonModule],
  templateUrl: './order-history.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderHistory {
  orderId = input.required<number>();
  events = signal<OrderHistoryEvent[]>([]);
  loading = signal(false);
  error = signal('');

  constructor(private readonly orderService: OrderService) {
    effect(() => this.load(this.orderId()));
  }

  load(orderId: number): void {
    this.loading.set(true);
    this.error.set('');
    this.orderService.getHistory(orderId).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: events => this.events.set(events),
      error: err => this.error.set(err?.error?.message ?? 'No se pudo cargar el historial.'),
    });
  }

  title(type: string): string {
    const labels: Record<string, string> = {
      ORDER_CREATED: 'Pedido creado', STATUS_CHANGED: 'Estado de la orden actualizado',
      ORDER_UPDATED: 'Datos de la orden modificados', ORDER_DELETED: 'Orden eliminada',
      ITEM_ADDED: 'Producto agregado', ITEM_REMOVED: 'Producto eliminado',
      ITEM_UPDATED: 'Producto o cantidad modificados', PAYMENT_UPDATED: 'Pago registrado o actualizado',
      PACKING_UPDATED: 'Estado de empaque actualizado',
    };
    return labels[type] ?? 'Cambio registrado';
  }
}
