export interface VariantStockHistory {
  productId: number;
  boxMode: 'MIXED_TONES' | 'SINGLE_TONE' | null;
  boxUnits: number | null;
  variants: VariantStockHistoryVariant[];
  batches: VariantStockHistoryBatch[];
}

export interface VariantStockHistoryVariant {
  id: number;
  toneName: string;
  toneCode: string;
  stock: number;
}

export interface VariantStockHistoryBatch {
  id: number;
  type: string;
  boxMode: 'MIXED_TONES' | 'SINGLE_TONE' | null;
  receivedAt: string | null;
  notes: string | null;
  units: VariantStockHistoryUnit[];
}

export interface VariantStockHistoryUnit {
  id: number;
  variantId: number;
  toneName: string;
  toneCode: string;
  unitNumber: number;
  state: 'AVAILABLE' | 'ORDER' | 'MANUAL';
  manualNote: string | null;
  orderItemId: number | null;
  orderId: number | null;
  orderCode: string | null;
  customerName: string | null;
  orderDate: string | null;
}
