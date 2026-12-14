import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  exportFileName,
  fillWorkbook,
  selectCarrierOrders,
  ShippingIssue,
  SkippedOrder,
  toShippingRows,
} from '../../../../shared/utils/shipping-excel.util';
import { OrderService } from '../../../manager-features/orders/services/order.service';
import { OrderResponseFull } from '../../../manager-features/orders/models/order-response-full.model';

export interface ExportResult {
  count: number;
  issues: ShippingIssue[];
  skipped: SkippedOrder[];   // SHALOM con datos incompletos (no exportadas)
}

@Injectable({ providedIn: 'root' })
export class ShippingExportService {
  private http = inject(HttpClient);
  private orderService = inject(OrderService);

  private readonly TEMPLATE_URL = 'assets/templates/formato-pro-masivo.xlsx';
  private readonly PAGE_SIZE = 200;

  /** Genera y descarga el Excel con las órdenes SHALOM completas del estado indicado. */
  async exportByStatus(statusId: number): Promise<ExportResult> {
    const all = await this.fetchAll(statusId);
    const { eligible, skipped } = selectCarrierOrders(all);
    if (eligible.length === 0) return { count: 0, issues: [], skipped };

    // ExcelJS se carga solo al exportar (no pesa en el bundle inicial)
    const mod: any = await import('exceljs');
    const Workbook = mod.Workbook ?? mod.default.Workbook;

    const template = await firstValueFrom(
      this.http.get(this.TEMPLATE_URL, { responseType: 'arraybuffer' })
    );
    const wb = new Workbook();
    await wb.xlsx.load(template);

    const { rows, issues } = toShippingRows(eligible);
    fillWorkbook(wb, rows);

    const buffer = await wb.xlsx.writeBuffer();
    this.download(
      new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      exportFileName()
    );
    return { count: rows.length, issues, skipped };
  }

  /** Recorre todas las páginas del listado filtrado por estado. */
  private async fetchAll(statusId: number): Promise<OrderResponseFull[]> {
    const all: OrderResponseFull[] = [];
    let page = 0;
    let last = false;
    while (!last) {
      const res = await firstValueFrom(
        this.orderService.getAll(page, this.PAGE_SIZE, '', undefined, statusId)
      );
      all.push(...res.content);
      last = res.last;
      page++;
    }
    return all.sort((a, b) => a.id - b.id);
  }

  private download(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
}