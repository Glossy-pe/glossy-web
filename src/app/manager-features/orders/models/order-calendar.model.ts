export interface OrderCalendarItem {
  id: number;
  orderCode: string;
  customerName: string;
  size?: string | null;
  dni?: string | null;
  shipper?: string | null;
  orderStatusId: number | null;
  scheduledSendAt: string | null;
  totalUnits?: number;
  packedUnits?: number;
  packageComplete?: boolean;
  stockSeparated?: boolean;
}
