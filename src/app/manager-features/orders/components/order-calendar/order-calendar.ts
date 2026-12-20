import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { FullCalendarComponent, FullCalendarModule } from '@fullcalendar/angular';
import {
  CalendarOptions, DatesSetArg, DayCellContentArg, EventApi, EventContentArg, EventInput,
} from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin, { DateClickArg } from '@fullcalendar/interaction';
import { Location } from '@angular/common';
import { OrderService } from '../../services/order.service';
import { OrderCalendarService } from '../../services/order-calendar.service';
import { OrderCalendarItem } from '../../models/order-calendar.model';
import { OrderStatusResponse } from '../../models/order-status-response.model';

const PALETTE = ['#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#64748b'];
const DEFAULT_COLOR = '#9ca3af';
/** Estados que no se muestran en el calendario */
const HIDDEN_STATUS_IDS = new Set([4, 5]);

/** Debe coincidir con el breakpoint `sm` de Tailwind (640px) */
const MOBILE_QUERY = '(max-width: 639px)';

/** Hora local sin zona: 2026-11-05T16:30:00 (nunca toISOString) */
function toLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

function toDateParam(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const VIEW_TO_PARAM: Record<string, string> = {
  dayGridMonth: 'month',
  timeGridWeek: 'week',
  timeGridDay: 'day',
  listWeek: 'list',
  listDay: 'listDay',
};

const PARAM_TO_VIEW: Record<string, string> = {
  month: 'dayGridMonth',
  week: 'timeGridWeek',
  day: 'timeGridDay',
  list: 'listWeek',
  listDay: 'listDay',
};

/** Opciones que cambian según el tamaño de pantalla */
function responsiveOptions(mobile: boolean): CalendarOptions {
  return mobile
    ? {
        headerToolbar: { left: 'prev,next', center: 'title', right: 'today' },
        footerToolbar: { center: 'dayGridMonth,timeGridDay,listWeek' },
        titleFormat: { year: 'numeric', month: 'short' },
        height: 'auto',
        dayMaxEvents: 2,
        // En táctil, mantener pulsado ~0.4s para arrastrar un evento
        eventLongPressDelay: 400,
        longPressDelay: 400,
      }
    : {
        headerToolbar: {
          left: 'prev,next today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek',
        },
        footerToolbar: false,
        titleFormat: { year: 'numeric', month: 'long' },
        height: 'calc(100vh - 12rem)',
        dayMaxEvents: 3,
        eventLongPressDelay: 1000,
        longPressDelay: 1000,
      };
}

@Component({
  selector: 'app-order-calendar',
  imports: [FullCalendarModule],
  templateUrl: './order-calendar.html',
  styleUrl: './order-calendar.scss',
})
export class OrderCalendar {
  private api = inject(OrderCalendarService);
  private orderService = inject(OrderService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private location = inject(Location);
  private calendar = viewChild(FullCalendarComponent);
  private mq = window.matchMedia(MOBILE_QUERY);

  private readonly initialViewParam = this.resolveInitialView();
  private readonly initialDateParam = this.resolveInitialDate();

  private range$ = new Subject<{ from: string; to: string }>();

  isMobile  = signal(this.mq.matches);
  orders    = signal<OrderCalendarItem[]>([]);
  statuses  = signal<OrderStatusResponse[]>([]);
  isLoading = signal(false);
  errorMsg  = signal<string | null>(null);

    // reemplaza totalInRange
  visibleOrders = computed(() =>
    this.orders().filter((o) => o.orderStatusId == null || !HIDDEN_STATUS_IDS.has(o.orderStatusId))
  );
  visibleStatuses = computed(() =>
    this.statuses().filter((s) => !HIDDEN_STATUS_IDS.has(s.id))
  );
  totalInRange = computed(() => this.visibleOrders().length);

  calendarOptions = signal<CalendarOptions>({
    plugins: [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin],
    locale: esLocale,
    initialView: this.initialViewParam,
    initialDate: this.initialDateParam,
    firstDay: 1,
    buttonText: { today: 'Hoy', month: 'Mes', week: 'Semana', day: 'Día', list: 'Lista', listDay: 'Lista día' },
    allDaySlot: false,
    nowIndicator: true,
    scrollTime: '08:00:00',
    navLinks: true,
    navLinkDayClick: (date: Date) => this.openDayList(date),
    dateClick: (info: DateClickArg) => this.openDayList(info.date),
    moreLinkText: (n) => `+${n} más`,
    eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
    editable: true,
    events: [],
    views: {
      listWeek: {
        eventContent: (arg: EventContentArg) => this.renderListEvent(arg),
      },
      listDay: {
        eventContent: (arg: EventContentArg) => this.renderListEvent(arg),
      },
    },
    datesSet: (arg) => this.onDatesSet(arg),
    eventClick: (info) => {
      info.jsEvent.preventDefault();
      this.openOrderInNewTab(info.event.id);
    },
    eventDrop: (info) => this.onEventDrop(info.event, info.revert),
    ...responsiveOptions(this.mq.matches),
  });

  constructor() {
    // Reaccionar a rotación de pantalla / cambio de tamaño
    const onChange = (e: MediaQueryListEvent) => this.applyResponsive(e.matches);
    this.mq.addEventListener('change', onChange);
    this.destroyRef.onDestroy(() => this.mq.removeEventListener('change', onChange));

    this.orderService.getStatuses().subscribe({
      next: (s) => { this.statuses.set(s); this.refreshOptions(); },
      error: (err) => console.error(err),
    });

    // switchMap cancela la petición anterior si el usuario cambia de mes rápido
    this.range$
      .pipe(
        tap(() => { this.isLoading.set(true); this.errorMsg.set(null); }),
        switchMap((r) =>
          this.api.getRange(r.from, r.to).pipe(
            catchError((err) => {
              console.error(err);
              this.errorMsg.set('No se pudo cargar el calendario.');
              return of([] as OrderCalendarItem[]);
            })
          )
        ),
        takeUntilDestroyed()
      )
      .subscribe((list) => {
        this.orders.set(list);
        this.isLoading.set(false);
        this.refreshOptions();
      });
  }

  colorOf(statusId: number | null): string {
    const i = this.statuses().findIndex((s) => s.id === statusId);
    return i >= 0 ? PALETTE[i % PALETTE.length] : DEFAULT_COLOR;
  }

  private statusLabelOf(statusId: number | null): string | null {
    const status = this.statuses().find((s) => s.id === statusId);
    return status?.description ?? status?.code ?? null;
  }

  private renderListEvent(arg: EventContentArg): { domNodes: HTMLElement[] } {
    const order = arg.event.extendedProps['order'] as OrderCalendarItem | undefined;
    const statusLabel = arg.event.extendedProps['statusLabel'] as string | null | undefined;
    const color = arg.event.backgroundColor || DEFAULT_COLOR;

    const container = document.createElement('div');
    container.className = 'fc-order-list-item';

    // Fila principal: cliente, #id / código y estado
    const header = document.createElement('div');
    header.className = 'fc-order-list-header';

    const name = document.createElement('span');
    name.className = 'fc-order-list-name';
    name.textContent = order?.customerName || arg.event.title;
    header.appendChild(name);

    if (order) {
      const idText = order.orderCode?.trim() ? `#${order.id} · ${order.orderCode}` : `#${order.id}`;
      const code = document.createElement('span');
      code.className = 'fc-order-list-code';
      code.textContent = idText;
      header.appendChild(code);
    }

    if (statusLabel) {
      const badge = document.createElement('span');
      badge.className = 'fc-order-list-status';
      badge.textContent = statusLabel;
      badge.style.color = color;
      badge.style.borderColor = color;
      badge.style.backgroundColor = `${color}1a`;
      header.appendChild(badge);
    }

    container.appendChild(header);

    if (order) {
      const operations = document.createElement('div');
      operations.className = 'fc-order-list-operations';
      if (order.packageComplete !== undefined) {
        const pack = document.createElement('span');
        pack.className = `fc-order-list-operation ${order.packageComplete ? 'is-complete' : 'is-pending'}`;
        const packed = order.packedUnits ?? 0;
        const total = order.totalUnits ?? 0;
        pack.textContent = order.packageComplete ? `Paquete completo · ${packed}/${total}` : `Paquete pendiente · ${packed}/${total}`;
        operations.appendChild(pack);
      }
      if (order.stockSeparated !== undefined) {
        const separated = document.createElement('span');
        separated.className = `fc-order-list-operation ${order.stockSeparated ? 'is-complete' : 'is-pending'}`;
        separated.textContent = order.stockSeparated ? 'Stock separado' : 'Stock sin separar';
        operations.appendChild(separated);
      }
      if (operations.childElementCount) container.appendChild(operations);
    }

    // Fila secundaria: talla, DNI y shipper
    if (order) {
      const hasMeta = !!(order.size?.trim() || order.dni?.trim() || order.shipper?.trim());
      if (hasMeta) {
        const meta = document.createElement('div');
        meta.className = 'fc-order-list-meta';

        if (order.size?.trim()) {
          const size = document.createElement('span');
          size.className = 'fc-order-list-size';
          size.textContent = order.size;
          meta.appendChild(size);
        }

        if (order.dni?.trim()) {
          const dniWrap = document.createElement('span');
          dniWrap.className = 'fc-order-list-chip';
          const lbl = document.createElement('span');
          lbl.className = 'fc-order-list-label';
          lbl.textContent = 'DNI';
          const val = document.createElement('span');
          val.className = 'fc-order-list-mono';
          val.textContent = order.dni;
          dniWrap.append(lbl, val);
          meta.appendChild(dniWrap);
        }

        if (order.shipper?.trim()) {
          const shipperWrap = document.createElement('span');
          shipperWrap.className = 'fc-order-list-chip';
          const lbl = document.createElement('span');
          lbl.className = 'fc-order-list-label';
          lbl.textContent = 'Envío';
          const val = document.createElement('span');
          val.textContent = order.shipper;
          shipperWrap.append(lbl, val);
          meta.appendChild(shipperWrap);
        }

        container.appendChild(meta);
      }
    }

    return { domNodes: [container] };
  }

  private applyResponsive(mobile: boolean): void {
    this.isMobile.set(mobile);
    this.calendarOptions.update((opts) => ({ ...opts, ...responsiveOptions(mobile) }));

    // La vista semanal en cuadrícula no cabe en móvil: pasar a lista
    const api = this.calendar()?.getApi();
    if (api && mobile && api.view.type === 'timeGridWeek') {
      api.changeView('listWeek');
    }
  }

  private resolveInitialView(): string {
    const viewParam = this.route.snapshot.queryParamMap.get('view');
    if (viewParam && PARAM_TO_VIEW[viewParam]) {
      return PARAM_TO_VIEW[viewParam];
    }
    return this.mq.matches ? 'listWeek' : 'dayGridMonth';
  }

  private resolveInitialDate(): string | undefined {
    const dateParam = this.route.snapshot.queryParamMap.get('date');
    return dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : undefined;
  }

  private openDayList(date: Date): void {
    const api = this.calendar()?.getApi();
    if (!api) return;
    api.changeView('listDay', date);
  }

  private onDatesSet(arg: DatesSetArg): void {
    // En vista mes, start/end incluye los días de relleno del mes anterior/siguiente
    this.range$.next({ from: toLocal(arg.start), to: toLocal(arg.end) });

    const viewParam = VIEW_TO_PARAM[arg.view.type] ?? arg.view.type;
    const dateParam = toDateParam(arg.view.currentStart);
    const currentView = this.route.snapshot.queryParamMap.get('view');
    const currentDate = this.route.snapshot.queryParamMap.get('date');
    if (currentView !== viewParam || currentDate !== dateParam) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { view: viewParam, date: dateParam },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  private onEventDrop(event: EventApi, revert: () => void): void {
    this.errorMsg.set(null);
    this.api.setSchedule(Number(event.id), toLocal(event.start!)).subscribe({
      next: (updated) => this.applyUpdate(updated),
      error: (err) => {
        console.error(err);
        revert();
        this.errorMsg.set('No se pudo mover la orden. Se restauró su fecha anterior.');
      },
    });
  }

  private applyUpdate(updated: OrderCalendarItem): void {
    this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
    this.refreshOptions();
  }

  private openOrderInNewTab(id: string): void {
    const tree = this.router.createUrlTree(['/manager/orders', id]);
    const url = this.location.prepareExternalUrl(this.router.serializeUrl(tree));
    window.open(url, '_blank', 'noopener');
  }

  // ---------- eventos y contador por día ----------

  private refreshOptions(): void {
    const counts = new Map<string, number>();
    const events: EventInput[] = [];

    for (const o of this.visibleOrders()) {
      if (!o.scheduledSendAt) continue;

      const day = o.scheduledSendAt.substring(0, 10);
      counts.set(day, (counts.get(day) ?? 0) + 1);

      const color = this.colorOf(o.orderStatusId);
      events.push({
        id: String(o.id),
        title: o.customerName,
        start: o.scheduledSendAt,
        backgroundColor: color,
        borderColor: color,
        extendedProps: {
          order: o,
          statusLabel: this.statusLabelOf(o.orderStatusId),
        },
      });
    }

    this.calendarOptions.update((opts) => ({
      ...opts,
      events,
      dayCellContent: (arg: DayCellContentArg) => {
        const n = counts.get(toLocal(arg.date).substring(0, 10)) ?? 0;
        const badge = n
          ? `<span class="fc-count-badge" title="${n} pedido(s)">${n}</span>`
          : '';
        return { html: `${badge}<span>${arg.dayNumberText}</span>` };
      },
    }));
  }
}
