export interface ShalomUser {
  id?: number | string;
  person_id?: number | string;
  name?: string;
  email?: string;
  points?: number;
}

export interface ShalomSessionStatus {
  authenticated: boolean;
  exists: boolean;
  expiresAt: string | null;
  remainingSeconds: number | null;
  updatedAt: string | null;
  user: ShalomUser | null;
}

export interface ShalomParty {
  name?: string;
  document?: string;
  phone?: string;
}

export interface ShalomLocation {
  name?: string;
  ubigeo?: string;
  address?: string;
}

export interface ShalomProduct {
  name?: string;
}

export interface ShalomShipment {
  id?: number | string;
  serviceOrderIdEmpresarial?: number | string;
  series?: string;
  guideNumber?: string;
  code?: string;
  shippingDate?: string;
  createdAt?: string;
  price?: number | string;
  swornDeclaration?: string;
  origin?: ShalomLocation;
  destination?: ShalomLocation;
  sender?: ShalomParty;
  receiver?: ShalomParty;
  product?: ShalomProduct;
  _source?: 'tracking' | 'history' | 'pending';
  [key: string]: unknown;
}

export interface ShalomShipmentsResponse {
  scope?: 'all' | 'tracking' | 'history';
  count: number;
  meta?: Record<string, unknown>;
  items: ShalomShipment[];
}

export interface ShalomShipmentDetailResponse {
  source: 'tracking' | 'history' | 'pending';
  shipment: ShalomShipment;
}

export type ShalomScope = 'all' | 'tracking' | 'history';
export type ShalomPerPage = 4 | 6 | 8 | 10;
