import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';

export interface AgencyDaySchedule {
  open: string | null;
  close: string | null;
}

export interface AgencySchedule {
  monday?: AgencyDaySchedule | null;
  tuesday?: AgencyDaySchedule | null;
  wednesday?: AgencyDaySchedule | null;
  thursday?: AgencyDaySchedule | null;
  friday?: AgencyDaySchedule | null;
  saturday?: AgencyDaySchedule | null;
  sunday?: AgencyDaySchedule | null;
}

export interface AgencyLimit {
  label: string;
  maxPackage: string | null;
  maxWeightKg: number | null;
  maxVolumeM3: number | null;
}

export interface AgencyRaw {
  code: string;
  name: string;
  department: string;
  province: string;
  district: string;
  address: string;
  ubigeo: string;
  latitude: number;
  longitude: number;
  schedule?: AgencySchedule | null;
  receivesShipments: boolean;
  airService: boolean;
  sendsShipments: boolean;
  receiveLimit?: AgencyLimit | null;
  sendLimit?: AgencyLimit | null;
}

export interface AgencyOption {
  id: number;
  code: string;
  label: string;    // "AMAZONAS / CHACHAPOYAS / CHACHAPOYAS / CHACHAPOYAS CO DOS DE MAYO"
  address: string;
  search: string;   // ubicación + dirección + código normalizados para buscar
}

export function normalize(s: string): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .trim();
}

export function formatAgencyLocation(a: Pick<AgencyRaw, 'department' | 'province' | 'district' | 'name'>): string {
  return [a.department, a.province, a.district, a.name]
    .map((p) => (p ?? '').trim())
    .filter(Boolean)
    .join(' / ');
}

export function formatDaySchedule(day?: AgencyDaySchedule | null): string {
  if (!day?.open || !day?.close) return 'Cerrado';
  return `${day.open} – ${day.close}`;
}

@Injectable({ providedIn: 'root' })
export class AgencyService {
  private readonly http = inject(HttpClient);
  private rawCache$?: Observable<AgencyRaw[]>;
  private optionsCache$?: Observable<AgencyOption[]>;

  /** Carga el JSON crudo una sola vez y lo comparte entre componentes (mapa, autocompletado, etc.). */
  loadRaw(): Observable<AgencyRaw[]> {
    return (this.rawCache$ ??= this.http
      .get<AgencyRaw[]>('assets/data/agencies.json')
      .pipe(
        catchError((err) => {
          console.warn('agencies.json:', err);
          return of([] as AgencyRaw[]);
        }),
        shareReplay(1)
      ));
  }

  /** Opciones listas para autocompletado de destinos (agencias que reciben envíos). */
  load(): Observable<AgencyOption[]> {
    return (this.optionsCache$ ??= this.loadRaw().pipe(
      map((raw) =>
        raw
          .filter((a) => a.receivesShipments !== false && !!a.name)
          .map((a, i) => {
            const label = formatAgencyLocation(a);
            return {
              id: i,
              code: a.code ?? '',
              label,
              address: a.address ?? '',
              search: normalize(`${label} ${a.address ?? ''} ${a.code ?? ''} ${a.ubigeo ?? ''}`),
            };
          })
      ),
      shareReplay(1)
    ));
  }
}
