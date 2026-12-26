import { jsPDF } from 'jspdf';
import { ShalomPerPage, ShalomShipment } from '../models/shalom.model';

interface ScaleConfig {
  orderSize: number;
  nameSize: number;
  labelSize: number;
  textSize: number;
  addrSize: number;
  headerH: number;
  pad: number;
  gap: number;
}

const GRID_LAYOUTS: Record<ShalomPerPage, [number, number]> = {
  4: [2, 2],
  6: [2, 3],
  8: [2, 4],
  10: [2, 5],
};

function cleanText(value: unknown, fallback = '-'): string {
  if (value === null || value === undefined) return fallback;
  const s = String(value).trim();
  return s.length > 0 ? s : fallback;
}

function scaleForRows(rows: number): ScaleConfig {
  if (rows <= 2) {
    return {
      orderSize: 18,
      nameSize: 17,
      labelSize: 12,
      textSize: 12,
      addrSize: 11,
      headerH: 27,
      pad: 4.2,
      gap: 2.8,
    };
  }
  if (rows === 3) {
    return {
      orderSize: 15.5,
      nameSize: 15,
      labelSize: 10.8,
      textSize: 10.8,
      addrSize: 9.8,
      headerH: 22.5,
      pad: 3.2,
      gap: 1.8,
    };
  }
  if (rows === 4) {
    return {
      orderSize: 13.5,
      nameSize: 12.5,
      labelSize: 9,
      textSize: 9,
      addrSize: 8.2,
      headerH: 18,
      pad: 2.6,
      gap: 1.4,
    };
  }
  return {
    orderSize: 11.8,
    nameSize: 10.6,
    labelSize: 7.8,
    textSize: 7.8,
    addrSize: 7.2,
    headerH: 15,
    pad: 2.2,
    gap: 1.1,
  };
}

function ptToMm(pt: number): number {
  return pt * 0.352778;
}

/**
 * Generates an A4 PDF grid of printable Shalom box labels directly in the browser using jsPDF.
 * Matches the 2-box card hierarchy:
 *  - Top white box: N° de Orden + Código
 *  - Bottom white box: Destinatario (name + N° DOC.) & Destino (ubigeo + agency + address)
 */
export function openShalomGuidesPdf(
  shipments: ShalomShipment[],
  perPage: ShalomPerPage = 6,
): void {
  if (!shipments.length) return;

  const [cols, rows] = GRID_LAYOUTS[perPage] ?? [2, 3];
  const slotsPerPage = cols * rows;
  const cfg = scaleForRows(rows);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  doc.setProperties({ title: 'Rótulos de Guías - Shalom Pro' });

  const pageW = 210;
  const pageH = 297;
  const marginX = 6;
  const marginY = 6;
  const gapX = 4;
  const gapY = 4;

  const cardW = (pageW - 2 * marginX - gapX * (cols - 1)) / cols;
  const cardH = (pageH - 2 * marginY - gapY * (rows - 1)) / rows;

  const drawCutGuides = () => {
    doc.setDrawColor(156, 163, 175); // #9ca3af
    doc.setLineWidth(0.18);
    doc.setLineDashPattern([1.2, 1.2], 0);
    for (let col = 1; col < cols; col++) {
      const vx = marginX + col * cardW + (col - 0.5) * gapX;
      doc.line(vx, marginY, vx, pageH - marginY);
    }
    for (let row = 1; row < rows; row++) {
      const hy = marginY + row * cardH + (row - 0.5) * gapY;
      doc.line(marginX, hy, pageW - marginX, hy);
    }
    doc.setLineDashPattern([], 0);
  };

  const drawWrapped = (
    text: string,
    x: number,
    yTop: number,
    maxW: number,
    fontSize: number,
    fontStyle: 'normal' | 'bold',
    color: [number, number, number],
    maxLines?: number,
  ): number => {
    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);

    let lines = doc.splitTextToSize(text, maxW) as string[];
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      const last = lines[maxLines - 1];
      lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -3).trimEnd()}...` : last;
    }

    const lineH = ptToMm(fontSize) * 1.22;
    let y = yTop;
    for (const line of lines) {
      doc.text(line, x, y, { baseline: 'top' });
      y += lineH;
    }
    return y;
  };

  shipments.forEach((item, idx) => {
    const slotIdx = idx % slotsPerPage;
    if (idx > 0 && slotIdx === 0) {
      doc.addPage();
    }
    if (slotIdx === 0) {
      drawCutGuides();
    }

    const row = Math.floor(slotIdx / cols);
    const col = slotIdx % cols;

    const cardX = marginX + col * (cardW + gapX);
    const cardY = marginY + row * (cardH + gapY);

    // Outer light-tinted card container (#f0f9ff)
    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(148, 163, 184); // #94a3b8
    doc.setLineWidth(0.25);
    doc.roundedRect(cardX, cardY, cardW, cardH, 2.5, 2.5, 'FD');

    const outerPad = 2.4;
    const innerX = cardX + outerPad;
    const innerCardW = cardW - 2 * outerPad;
    const textX = innerX + cfg.pad;
    const textW = innerCardW - 2 * cfg.pad;
    const boxGap = 2.2;

    // Top white box: N° de Orden + Código
    const topBoxY = cardY + outerPad;
    const topBoxH = cfg.headerH;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225); // #cbd5e1
    doc.setLineWidth(0.22);
    doc.roundedRect(innerX, topBoxY, innerCardW, topBoxH, 2.2, 2.2, 'FD');

    // Bottom white box: Destinatario + Destino
    const botBoxY = topBoxY + topBoxH + boxGap;
    const botBoxH = cardY + cardH - outerPad - botBoxY;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.22);
    doc.roundedRect(innerX, botBoxY, innerCardW, botBoxH, 2.2, 2.2, 'FD');

    const nroOrden = cleanText(item.serviceOrderIdEmpresarial ?? item.id);
    const codigoOrden = cleanText(item.code);
    const recName = cleanText(item.receiver?.name);
    const recDoc = cleanText(item.receiver?.document);
    const agencyName = cleanText(item.destination?.name);
    const agencyUbigeo = cleanText(item.destination?.ubigeo).replace(/ \/ /g, ' - ');
    const agencyAddress = cleanText(item.destination?.address);

    // Top box text (vertically centered)
    const orderLineH = ptToMm(cfg.orderSize) * 1.22;
    const topTextTotalH = orderLineH * 2 + 1.2;
    let curY = topBoxY + Math.max(1.5, (topBoxH - topTextTotalH) / 2);
    curY = drawWrapped(`N° de Orden: ${nroOrden}`, textX, curY, textW, cfg.orderSize, 'bold', [30, 41, 59], 1);
    curY += 1.2;
    drawWrapped(`Código: ${codigoOrden}`, textX, curY, textW, cfg.orderSize, 'bold', [30, 41, 59], 1);

    // Bottom box content
    let y = botBoxY + cfg.pad * 0.85;
    const g = cfg.gap;

    y = drawWrapped('Destinatario:', textX, y, textW, cfg.labelSize, 'bold', [55, 65, 81], 1);
    y += g * 0.35;
    y = drawWrapped(recName, textX, y, textW, cfg.nameSize, 'bold', [31, 41, 55], 2);
    y += g * 0.45;
    y = drawWrapped(`N° DOC. ${recDoc}`, textX, y, textW, cfg.textSize, 'bold', [55, 65, 81], 1);

    y += g * 1.05;
    y = drawWrapped('Destino:', textX, y, textW, cfg.labelSize, 'bold', [55, 65, 81], 1);
    y += g * 0.3;
    y = drawWrapped(agencyUbigeo, textX, y, textW, cfg.textSize, 'normal', [55, 65, 81], 2);
    y += g * 0.35;
    y = drawWrapped(agencyName, textX, y, textW, cfg.nameSize, 'bold', [31, 41, 55], 2);
    y += g * 0.35;

    const remainingH = botBoxY + botBoxH - 1.8 - y;
    const addrLineH = ptToMm(cfg.addrSize) * 1.22;
    const maxAddrLines = Math.max(1, Math.floor(remainingH / addrLineH));
    drawWrapped(agencyAddress, textX, y, textW, cfg.addrSize, 'normal', [55, 65, 81], maxAddrLines);
  });

  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
