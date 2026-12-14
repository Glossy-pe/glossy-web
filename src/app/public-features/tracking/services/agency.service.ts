import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';

interface AgenciaRaw {
  nombre: string;
  lat: number;
  lng: number;
  ubicacion: string;            // "Amazonas / Chachapoyas / Chachapoyas / Chachapoyas Co Dos De Mayo"
  direccion: string;
  tipo: string;
  horario_lunes_sabado: string;
  horario_domingo: string;
  telefono: string;
}

export interface AgencyOption {
  id: number;
  label: string;   // "Amazonas / Chachapoyas / Chachapoyas / Chachapoyas Co Dos De Mayo"
  search: string;  // ubicación + dirección normalizadas para buscar
}

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .trim();
}

@Injectable({ providedIn: 'root' })
export class AgencyService {
  private http = inject(HttpClient);
  private cache$?: Observable<AgencyOption[]>;

  /** Carga el JSON una sola vez y lo comparte entre componentes. */
  load(): Observable<AgencyOption[]> {
    return (this.cache$ ??= this.http
      .get<AgenciaRaw[]>('assets/data/agencias.json')
      .pipe(
        map(raw =>
          raw
            .filter(a => !!a.ubicacion)
            .map((a, i) => ({
              id: i,
              label: a.ubicacion,
              search: normalize(`${a.ubicacion} ${a.direccion ?? ''}`),
            }))
        ),
        catchError(err => {
          console.warn('agencias.json:', err);
          return of([] as AgencyOption[]);
        }),
        shareReplay(1)
      ));
  }
}