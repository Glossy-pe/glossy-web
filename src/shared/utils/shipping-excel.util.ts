import type { Workbook } from 'exceljs';

/** Constantes del formato del operador */
export const ORIGEN = 'AV. LA MARINA';
export const DECLARACION_JURADA = 'COSMÉTICOS / BISUTERÍA (USO PERSONAL)';
export const DEFAULT_PHONE = '999999999';
export const SHEET_NAME = 'Hoja1';
export const CARRIER = 'SHALOM';

const FIRST_ROW = 2;
const TEMPLATE_LAST_ROW = 499; // la plantilla trae validaciones y fórmulas hasta aquí

/** [alto, ancho, largo, peso] por tipo de mercadería (mismos valores que las fórmulas de la plantilla) */
const DIMS: Record<string, [number, number, number, number]> = {
  'SOBRE':       [0.1,  0.1,  0.15, 0],
  'PAQUETE XXS': [0.15, 0.1,  0.1,  0.25],
  'PAQUETE XS':  [0.2,  0.15, 0.12, 0.5],
  'PAQUETE S':   [0.3,  0.3,  0.12, 2],
  'PAQUETE M':   [0.3,  0.24, 0.2,  5],
  'PAQUETE L':   [0.42, 0.3,  0.23, 10],
};
const SIZES = new Set(['XXS', 'XS', 'S', 'M', 'L']);

export interface OrderLike {
  id: number;
  orderCode?: string;
  customerName: string;
  customerAddress: string;
  size?: string | null;
  dni?: string | null;
  shipper?: string | null;
}

export interface ShippingRow {
  dni: string;
  phone: string;
  destino: string;
  mercaderia: string;
}

export interface ShippingIssue {
  orderCode: string;
  customerName: string;
  problem: string;
}

/** Orden del transportista indicado que no se exportó por datos incompletos. */
export interface SkippedOrder {
  id: number;
  orderCode: string;
  missing: string[];   // ej. ['dni', 'size']
}

/* ───────────── Filtro: solo SHALOM y con todos los datos ───────────── */

/** Lleno = no vacío y distinto del placeholder 'NA' con el que se crean las órdenes por defecto. */
function isFilled(v: string | null | undefined): boolean {
  const t = (v ?? '').trim().toUpperCase();
  return t !== '' && t !== 'NA';
}

function missingFields(o: OrderLike): string[] {
  const required: [string, string | null | undefined][] = [
    ['customerName', o.customerName],
    ['customerAddress', o.customerAddress],
    ['size', o.size],
    ['dni', o.dni],
    ['shipper', o.shipper],
  ];
  return required.filter(([, v]) => !isFilled(v)).map(([k]) => k);
}

/**
 * Deja solo las órdenes del transportista dado y con todos los datos completos.
 * - Otro transportista (completo): se ignora sin avisar.
 * - Sin transportista válido: no se sabe si es SHALOM, se reporta como incompleta.
 * - SHALOM con datos faltantes: se reporta en `skipped`.
 */
export function selectCarrierOrders<T extends OrderLike>(
  orders: T[],
  carrier = CARRIER
): { eligible: T[]; skipped: SkippedOrder[] } {
  const eligible: T[] = [];
  const skipped: SkippedOrder[] = [];

  for (const o of orders) {
    const missing = missingFields(o);
    const noCarrier = missing.includes('shipper');
    const isCarrier = (o.shipper ?? '').trim().toUpperCase() === carrier;

    if (!noCarrier && !isCarrier) continue;
    if (missing.length > 0) {
      skipped.push({ id: o.id, orderCode: o.orderCode ?? `#${o.id}`, missing });
      continue;
    }
    eligible.push(o);
  }
  return { eligible, skipped };
}

/* ───────────── Armado de filas ───────────── */

/**
 * Teléfono: primer segmento del nombre ("934 533 233 - ..."), solo dígitos.
 * Si no hay un número de 9 dígitos (ej. "Ana", "@ana") -> 999999999.
 */
export function parsePhone(customerName: string): string {
  const first = (customerName ?? '').split(/\s+-\s+/)[0] ?? '';
  let digits = first.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('51')) digits = digits.slice(2);
  return digits.length === 9 ? digits : DEFAULT_PHONE;
}

/** "JUNIN / HUANCAYO / HUANCAYO / HUANCAYO JR. ICA" -> "HUANCAYO JR. ICA" */
export function parseDestination(address: string): string {
  const segs = (address ?? '').split('/').map(s => s.trim()).filter(Boolean);
  return (segs.length ? segs[segs.length - 1] : '').toUpperCase();
}

export function toShippingRows(orders: OrderLike[]): { rows: ShippingRow[]; issues: ShippingIssue[] } {
  const rows: ShippingRow[] = [];
  const issues: ShippingIssue[] = [];

  for (const o of orders) {
    const dni = (o.dni ?? '').replace(/\s+/g, '');
    const size = (o.size ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
    // XXS -> PAQUETE XXS, SOBRE -> SOBRE
    const mercaderia = SIZES.has(size) ? `PAQUETE ${size}` : size;
    const destino = parseDestination(o.customerAddress);

    const problems: string[] = [];
    if (!DIMS[mercaderia]) problems.push(`Mercadería no reconocida: "${size || '(vacía)'}"`);
    if (!destino) problems.push('Dirección vacía');

    for (const problem of problems) {
      issues.push({ orderCode: o.orderCode ?? `#${o.id}`, customerName: o.customerName, problem });
    }
    rows.push({ dni, phone: parsePhone(o.customerName), destino, mercaderia });
  }
  return { rows, issues };
}

/* ───────────── Excel ───────────── */

/** Fórmula equivalente a la de la plantilla: =IF(H2="SOBRE",x,IF(H2="PAQUETE XXS",y,...,"")) */
function dimFormula(idx: number, r: number): string {
  const keys = Object.keys(DIMS);
  let f = '""';
  for (let i = keys.length - 1; i >= 0; i--) {
    f = `IF(H${r}="${keys[i]}",${DIMS[keys[i]][idx]},${f})`;
  }
  return f;
}

/**
 * Rellena Hoja1 de la plantilla (ya cargada en `wb`) con las filas dadas.
 * Limpia los datos de ejemplo y conserva validaciones, hojas ocultas y estilos.
 */
export function fillWorkbook(wb: Workbook, rows: ShippingRow[]): void {
  const ws = wb.getWorksheet(SHEET_NAME);
  if (!ws) throw new Error(`La plantilla no tiene la hoja "${SHEET_NAME}"`);

  const lastRow = Math.max(TEMPLATE_LAST_ROW, FIRST_ROW + rows.length - 1);

  for (let r = FIRST_ROW; r <= lastRow; r++) {
    const d = rows[r - FIRST_ROW];
    const cell = (c: string) => ws.getCell(`${c}${r}`);

    cell('A').numFmt = '@';
    cell('B').numFmt = '@';
    cell('A').value = d ? d.dni : null;
    cell('B').value = d ? d.phone : null;
    cell('F').value = d ? ORIGEN : null;
    cell('G').value = d ? d.destino : null;
    cell('H').value = d ? d.mercaderia : null;
    cell('M').value = d ? 1 : null;
    cell('N').value = d ? DECLARACION_JURADA : null;

    // ALTO / ANCHO / LARGO / PESO: fórmulas de la plantilla + resultado en caché
    const dims = d ? DIMS[d.mercaderia] : undefined;
    (['I', 'J', 'K', 'L'] as const).forEach((col, i) => {
      cell(col).value = { formula: dimFormula(i, r), result: dims ? dims[i] : '' } as any;
    });
  }

  wb.calcProperties.fullCalcOnLoad = true;
}

export function exportFileName(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Formato-Pro-Masivo-${date.getFullYear()}_${p(date.getMonth() + 1)}_${p(date.getDate())}.xlsx`;
}