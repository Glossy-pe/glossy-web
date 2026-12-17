import {
  Component,
  signal,
  computed,
  ChangeDetectionStrategy,
  ElementRef,
  viewChild,
  OnDestroy,
  NgZone,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  AgencySchedule,
  AgencyService,
  formatAgencyLocation,
  formatDaySchedule,
} from '../../services/agency.service';

interface AgenciaPin {
  id: number;
  code: string;
  lat: number;
  lng: number;
  nombre: string;
  ubicacion: string;
  departamento: string;
  provincia: string;
  distrito: string;
  direccion: string;
  schedule: AgencySchedule | null;
  horarioSemana: string;
  horarioDomingo: string;
  receivesShipments: boolean;
  sendsShipments: boolean;
  airService: boolean;
  receiveLimitLabel: string | null;
  searchText: string;
}

interface FormData {
  apPaterno: string;
  apMaterno: string;
  nombre: string;
  dni: string;
  celular: string;
}

const WEEKDAY_KEY_MAP: Record<string, keyof AgencySchedule> = {
  Mon: 'monday',
  Tue: 'tuesday',
  Wed: 'wednesday',
  Thu: 'thursday',
  Fri: 'friday',
  Sat: 'saturday',
  Sun: 'sunday',
};

@Component({
  selector: 'app-agencies-map',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './agencies-map.html',
  styleUrl: './agencies-map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgenciesMap implements OnDestroy {
  private readonly INITIAL_LAT = -12.046374;
  private readonly INITIAL_LNG = -77.042793;
  private readonly BATCH = 60;

  private readonly agencyService = inject(AgencyService);

  /** Abierto / cerrado según el horario de hoy (hora de Lima). null si no se puede determinar. */
  estado = computed(() => {
    const p = this.selected();
    return p ? this.openState(p) : null;
  });

  // ── Estado ────────────────────────────────────────────────────────────────
  ready         = signal(false);
  selected      = signal<AgenciaPin | null>(null);
  showSearch    = signal(false);
  showForm      = signal(false);
  searchQuery   = signal('');
  formSubmitted = signal(false);

  searchResults = computed(() => {
    const q = this.norm(this.searchQuery());
    if (q.length < 2) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return this.allPins
      .filter((p) => tokens.every((t) => p.searchText.includes(t)))
      .slice(0, 40);
  });

  form: FormData = { apPaterno: '', apMaterno: '', nombre: '', dni: '', celular: '' };

  mapContainer = viewChild<ElementRef<HTMLDivElement>>('mapContainer');

  private map!: google.maps.Map;
  private allPins: AgenciaPin[] = [];
  private visibleMarkers = new Map<number, google.maps.Marker>();
  private activeMarkerId: number | null = null;
  private idleListener?: google.maps.MapsEventListener;
  private renderTimer?: ReturnType<typeof setTimeout>;

  constructor(private zone: NgZone) {
    this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    const [pins] = await Promise.all([this.loadPins(), this.loadMapsScript()]);
    this.allPins = pins;
    this.initMap();
  }

  private async loadPins(): Promise<AgenciaPin[]> {
    try {
      const raw = await firstValueFrom(this.agencyService.loadRaw());
      return raw
        .map((a, i) => {
          const lat = Number(a.latitude);
          const lng = Number(a.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
            return null;
          }
          const ubicacion = formatAgencyLocation(a);
          return {
            id: i,
            code: a.code ?? '',
            lat,
            lng,
            nombre: a.name ?? '',
            ubicacion,
            departamento: a.department ?? '',
            provincia: a.province ?? '',
            distrito: a.district ?? '',
            direccion: a.address ?? '',
            schedule: a.schedule ?? null,
            horarioSemana: formatDaySchedule(a.schedule?.monday),
            horarioDomingo: formatDaySchedule(a.schedule?.sunday),
            receivesShipments: a.receivesShipments !== false,
            sendsShipments: a.sendsShipments !== false,
            airService: a.airService === true,
            receiveLimitLabel: a.receiveLimit?.label ?? null,
            searchText: this.norm(
              `${ubicacion} ${a.address ?? ''} ${a.name ?? ''} ${a.code ?? ''} ${a.ubigeo ?? ''}`
            ),
          } as AgenciaPin;
        })
        .filter((p): p is AgenciaPin => p !== null);
    } catch (e) {
      console.warn('agencies.json:', e);
      return [];
    }
  }

  private loadMapsScript(): Promise<void> {
    if (window.google?.maps) return Promise.resolve();
    return new Promise((resolve, reject) => {
      (window as any).__mapsReady = resolve;
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=AIzaSyDs8OTggHYGLRc_pJbUzN1NVSwjrOx9wYg&callback=__mapsReady&loading=async`;
      s.async = s.defer = true;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  private initMap(): void {
    const el = this.mapContainer()?.nativeElement;
    if (!el) return;

    this.map = new google.maps.Map(el, {
      center: { lat: this.INITIAL_LAT, lng: this.INITIAL_LNG },
      zoom: 12,
      disableDefaultUI: true,
      gestureHandling: 'greedy',
      clickableIcons: false,
      styles: [
        { featureType: 'poi', stylers: [{ visibility: 'off' }] },
        { featureType: 'transit', stylers: [{ visibility: 'off' }] },
      ],
    });

    this.idleListener = this.map.addListener('idle', () => this.scheduleRender());
    this.map.addListener('click', () => this.zone.run(() => this.deselect()));
    this.zone.run(() => this.ready.set(true));
    this.scheduleRender();
  }

  private scheduleRender(): void {
    clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => this.renderViewport(), 150);
  }

  private renderViewport(): void {
    const bounds = this.map.getBounds();
    if (!bounds) return;

    const inView = new Set(
      this.allPins
        .filter((p) => bounds.contains({ lat: p.lat, lng: p.lng }))
        .map((p) => p.id)
    );

    for (const [id, marker] of this.visibleMarkers) {
      if (!inView.has(id)) {
        marker.setMap(null);
        this.visibleMarkers.delete(id);
      }
    }

    this.addInBatches([...inView].filter((id) => !this.visibleMarkers.has(id)));
  }

  private addInBatches(ids: number[], offset = 0): void {
    const pinMap = new Map(this.allPins.map((p) => [p.id, p]));
    for (const id of ids.slice(offset, offset + this.BATCH)) {
      const pin = pinMap.get(id);
      if (!pin || this.visibleMarkers.has(id)) continue;
      const marker = new google.maps.Marker({
        position: { lat: pin.lat, lng: pin.lng },
        map: this.map,
        title: pin.nombre,
        icon: this.icon(false),
        optimized: true,
      });
      marker.addListener('click', () => this.zone.run(() => this.selectPin(pin, marker)));
      this.visibleMarkers.set(id, marker);
    }
    if (offset + this.BATCH < ids.length) {
      requestAnimationFrame(() => this.addInBatches(ids, offset + this.BATCH));
    }
  }

  private selectPin(pin: AgenciaPin, marker?: google.maps.Marker): void {
    if (this.activeMarkerId !== null) {
      this.visibleMarkers.get(this.activeMarkerId)?.setIcon(this.icon(false));
    }
    if (marker) {
      marker.setIcon(this.icon(true));
      this.activeMarkerId = pin.id;
    }
    this.selected.set(pin);
    this.showSearch.set(false);
    this.showForm.set(false);
    this.searchQuery.set('');
  }

  deselect(): void {
    if (this.activeMarkerId !== null) {
      this.visibleMarkers.get(this.activeMarkerId)?.setIcon(this.icon(false));
      this.activeMarkerId = null;
    }
    this.selected.set(null);
    this.showForm.set(false);
  }

  private icon(active: boolean): google.maps.Symbol {
    return {
      path: google.maps.SymbolPath.CIRCLE,
      scale: active ? 16 : 12,
      fillColor: active ? '#E11D48' : '#1D4ED8',
      fillOpacity: 1,
      strokeWeight: 2.5,
      strokeColor: '#fff',
    };
  }

  // ── Búsqueda ──────────────────────────────────────────────────────────────
  onSearchInput(value: string): void {
    this.searchQuery.set(value);
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.showSearch.set(false);
  }

  closeSearch(): void {
    this.showSearch.set(false);
    this.searchQuery.set('');
  }

  pickFromSearch(pin: AgenciaPin): void {
    this.map.setCenter({ lat: pin.lat, lng: pin.lng });
    this.map.setZoom(16);
    const marker = this.visibleMarkers.get(pin.id);
    this.zone.run(() => this.selectPin(pin, marker));
    setTimeout(() => {
      const m = this.visibleMarkers.get(pin.id);
      if (m && this.activeMarkerId === pin.id) m.setIcon(this.icon(true));
    }, 400);
  }

  // ── Formulario ────────────────────────────────────────────────────────────
  openForm(): void {
    this.form = { apPaterno: '', apMaterno: '', nombre: '', dni: '', celular: '' };
    this.formSubmitted.set(false);
    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
  }

  submitForm(): void {
    const { apPaterno, apMaterno, nombre, dni, celular } = this.form;
    if (!apPaterno || !apMaterno || !nombre || !dni || !celular) return;

    const agencia = this.selected()?.ubicacion || this.selected()?.nombre || '';

    const mensaje =
      `📦 *NUEVA SELECCIÓN DE AGENCIA*\n\n` +
      `🏢 *Agencia:* ${agencia}\n\n` +
      `👤 *Datos del destinatario*\n` +
      `• Apellido paterno: ${apPaterno}\n` +
      `• Apellido materno: ${apMaterno}\n` +
      `• Nombre: ${nombre}\n` +
      `• DNI / CE: ${dni}\n` +
      `• Celular: ${celular}`;

    const url = `https://api.whatsapp.com/send?phone=51996629113&text=${encodeURIComponent(mensaje)}`;
    window.open(url, '_blank');

    this.formSubmitted.set(true);
  }

  goToMyLocation(): void {
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => {
        this.map.panTo({ lat: coords.latitude, lng: coords.longitude });
        this.map.setZoom(15);
      },
      (err) => console.warn('GPS:', err.message)
    );
  }

  ngOnDestroy(): void {
    clearTimeout(this.renderTimer);
    this.idleListener?.remove();
    this.visibleMarkers.forEach((m) => m.setMap(null));
    delete (window as any).__mapsReady;
  }

  private norm(s: string): string {
    return (s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  }

  /** Convierte "08:00" -> 480 minutos desde medianoche. */
  private toMinutes(hhmm: string | null | undefined): number | null {
    if (!hhmm) return null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  private openState(p: AgenciaPin): 'abierto' | 'cerrado' | null {
    if (!p.schedule) return null;

    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Lima',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    const get = (t: string) => parts.find((x) => x.type === t)?.value ?? '';

    const dayKey = WEEKDAY_KEY_MAP[get('weekday')];
    if (!dayKey) return null;

    const daySchedule = p.schedule[dayKey];
    if (!daySchedule || !daySchedule.open || !daySchedule.close) return 'cerrado';

    const openMin = this.toMinutes(daySchedule.open);
    const closeMin = this.toMinutes(daySchedule.close);
    if (openMin === null || closeMin === null) return null;

    const now = Number(get('hour')) * 60 + Number(get('minute'));
    return now >= openMin && now < closeMin ? 'abierto' : 'cerrado';
  }
}
