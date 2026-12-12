import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Hsl, hexToHsl, hslToHex, nearestShade } from '../../models/color.utils';
import {
  FINISHES,
  FINISH_LABELS,
  LipstickFinish,
  LipstickShade,
  SAMPLE_SHADES,
} from '../../models/lipstick.model';
import { FaceLandmarkerService } from '../../services/face-landmarker.service';
import { LipstickRendererService } from '../../services/lipstick-renderer.service';

type Status = 'idle' | 'loading' | 'running' | 'error';

const INITIAL_HSL = hexToHsl(SAMPLE_SHADES[0].hex);
const HUE_TRACK =
  'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)';

@Component({
  selector: 'app-lipstick-try-on',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      input[type='range'].picker {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 14px;
        border-radius: 9999px;
        outline: none;
      }
      input[type='range'].picker::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 24px;
        height: 24px;
        border-radius: 9999px;
        background: #fff;
        border: 3px solid #171717;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
        cursor: pointer;
      }
      input[type='range'].picker::-moz-range-thumb {
        width: 18px;
        height: 18px;
        border-radius: 9999px;
        background: #fff;
        border: 3px solid #171717;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
        cursor: pointer;
      }
    `,
  ],
  template: `
    <section class="mx-auto flex w-full max-w-md flex-col gap-4">
      <div class="relative overflow-hidden rounded-2xl bg-neutral-900 aspect-[4/3]">
        <video #video class="hidden" playsinline muted></video>
        <canvas #canvas class="h-full w-full -scale-x-100 object-cover"></canvas>

        @if (status() !== 'running') {
          <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
            @switch (status()) {
              @case ('loading') {
                <p class="text-sm">Preparando cámara y modelo…</p>
              }
              @case ('error') {
                <p class="text-sm text-red-300">{{ errorMessage() }}</p>
                <button type="button" class="rounded-full bg-white px-5 py-2 text-sm font-medium text-neutral-900" (click)="start()">
                  Reintentar
                </button>
              }
              @default {
                <p class="text-sm text-neutral-200">
                  Tu video se procesa en tu dispositivo y no se guarda ni se envía.
                </p>
                <button type="button" class="rounded-full bg-white px-5 py-2 text-sm font-medium text-neutral-900" (click)="start()">
                  Activar cámara
                </button>
              }
            }
          </div>
        }
      </div>

      <!-- Picker de color -->
      <div class="flex flex-col gap-3 rounded-2xl border border-neutral-200 p-4">
        <div class="flex items-center gap-3">
          <span
            class="h-9 w-9 shrink-0 rounded-full border border-neutral-300"
            [style.background-color]="activeHex()"
          ></span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium">{{ shadeName() }}</p>
            <p class="text-xs text-neutral-500">
              {{ activeHex().toUpperCase() }} · {{ finishLabels[activeFinish()] }}
            </p>
          </div>
          <label class="cursor-pointer text-xs text-neutral-600 underline">
            Color exacto
            <input
              type="color"
              class="sr-only"
              [value]="activeHex()"
              (input)="onNativeColor($any($event.target).value)"
            />
          </label>
        </div>

        <label class="flex flex-col gap-1 text-xs text-neutral-600">
          Color
          <input
            type="range"
            class="picker"
            min="0"
            max="360"
            step="1"
            aria-label="Tono del color"
            [style.background]="hueTrack"
            [value]="hue()"
            (input)="onHsl('h', $any($event.target).value)"
          />
        </label>

        <label class="flex flex-col gap-1 text-xs text-neutral-600">
          Saturación
          <input
            type="range"
            class="picker"
            min="0"
            max="100"
            step="1"
            aria-label="Saturación"
            [style.background]="satTrack()"
            [value]="sat()"
            (input)="onHsl('s', $any($event.target).value)"
          />
        </label>

        <label class="flex flex-col gap-1 text-xs text-neutral-600">
          Luminosidad
          <input
            type="range"
            class="picker"
            min="10"
            max="90"
            step="1"
            aria-label="Luminosidad"
            [style.background]="lightTrack()"
            [value]="light()"
            (input)="onHsl('l', $any($event.target).value)"
          />
        </label>
      </div>

      <!-- Tonos del catálogo (atajos) -->
      <div class="flex flex-col gap-2">
        <p class="text-xs text-neutral-500">Tonos del catálogo</p>
        <div class="flex flex-wrap gap-3" role="radiogroup" aria-label="Tonos del catálogo">
          @for (shade of shades(); track shade.id) {
            <button
              type="button"
              role="radio"
              class="h-8 w-8 rounded-full ring-offset-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
              [class.ring-2]="selectedShade()?.id === shade.id"
              [class.ring-neutral-900]="selectedShade()?.id === shade.id"
              [style.background-color]="shade.hex"
              [attr.aria-checked]="selectedShade()?.id === shade.id"
              [attr.aria-label]="shade.name"
              [title]="shade.name"
              (click)="selectShade(shade)"
            ></button>
          }
        </div>
      </div>

      <!-- Acabado -->
      <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Acabado">
        @for (f of finishes; track f) {
          <button
            type="button"
            role="radio"
            class="rounded-full border px-3 py-1 text-xs transition"
            [class.bg-neutral-900]="activeFinish() === f"
            [class.text-white]="activeFinish() === f"
            [class.border-neutral-900]="activeFinish() === f"
            [class.border-neutral-300]="activeFinish() !== f"
            [attr.aria-checked]="activeFinish() === f"
            (click)="finishOverride.set(f)"
          >
            {{ finishLabels[f] }}
          </button>
        }
      </div>

      <label class="flex items-center gap-3 text-xs text-neutral-600">
        Intensidad
        <input
          type="range"
          min="0.3"
          max="1.4"
          step="0.05"
          class="flex-1"
          [value]="intensity()"
          (input)="intensity.set(+$any($event.target).value)"
        />
      </label>

      <!-- Carrito -->
      <div class="flex items-center justify-between gap-4">
        @if (selectedShade()) {
          <p class="text-xs text-neutral-500">Tono del catálogo</p>
          <button
            type="button"
            class="rounded-full bg-neutral-900 px-5 py-2 text-sm font-medium text-white"
            (click)="addSelected()"
          >
            Agregar al carrito
          </button>
        } @else if (nearest(); as near) {
          <div class="flex min-w-0 items-center gap-2">
            <span
              class="h-5 w-5 shrink-0 rounded-full border border-neutral-300"
              [style.background-color]="near.hex"
            ></span>
            <p class="truncate text-xs text-neutral-500">Más cercano: {{ near.name }}</p>
          </div>
          <button
            type="button"
            class="rounded-full bg-neutral-900 px-5 py-2 text-sm font-medium text-white"
            (click)="addSelected()"
          >
            Agregar este tono
          </button>
        }
      </div>
    </section>
  `,
})
export class LipstickTryOnComponent implements OnDestroy {
  private readonly zone = inject(NgZone);
  private readonly landmarker = inject(FaceLandmarkerService);
  private readonly renderer = inject(LipstickRendererService);

  /** Tonos del catálogo; conectar con los productos de Glossy. */
  readonly shades = input<LipstickShade[]>(SAMPLE_SHADES);
  readonly addToCart = output<LipstickShade>();

  readonly finishes = FINISHES;
  readonly finishLabels = FINISH_LABELS;
  readonly hueTrack = HUE_TRACK;

  /** Tono del catálogo elegido; null cuando el usuario usa el picker libre. */
  readonly selectedShade = signal<LipstickShade | null>(SAMPLE_SHADES[0]);

  // Color del picker libre (HSL).
  readonly hue = signal(INITIAL_HSL.h);
  readonly sat = signal(INITIAL_HSL.s);
  readonly light = signal(INITIAL_HSL.l);

  /** Acabado elegido manualmente para comparar; null = el del producto. */
  readonly finishOverride = signal<LipstickFinish | null>(null);

  readonly intensity = signal(1);
  readonly status = signal<Status>('idle');
  readonly errorMessage = signal('');

  private readonly pickerHex = computed(() =>
    hslToHex({ h: this.hue(), s: this.sat(), l: this.light() }),
  );
  /** Color que se aplica a los labios. */
  readonly activeHex = computed(() => this.selectedShade()?.hex ?? this.pickerHex());
  readonly activeFinish = computed<LipstickFinish>(
    () => this.finishOverride() ?? this.selectedShade()?.finish ?? 'matte',
  );
  readonly shadeName = computed(() => this.selectedShade()?.name ?? 'Color personalizado');
  /** Tono del catálogo más parecido al color personalizado. */
  readonly nearest = computed(() => nearestShade(this.activeHex(), this.shades()));

  readonly satTrack = computed(
    () =>
      `linear-gradient(to right, hsl(${this.hue()}, 0%, ${this.light()}%), hsl(${this.hue()}, 100%, ${this.light()}%))`,
  );
  readonly lightTrack = computed(
    () =>
      `linear-gradient(to right, hsl(${this.hue()}, ${this.sat()}%, 10%), hsl(${this.hue()}, ${this.sat()}%, 50%), hsl(${this.hue()}, ${this.sat()}%, 90%))`,
  );

  private readonly videoRef = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private stream: MediaStream | null = null;
  private rafId = 0;
  private running = false;

  selectShade(shade: LipstickShade): void {
    this.selectedShade.set(shade);
    this.finishOverride.set(null); // vuelve al acabado propio del producto
    const { h, s, l } = hexToHsl(shade.hex);
    this.hue.set(h);
    this.sat.set(s);
    this.light.set(l);
  }

  onHsl(part: keyof Hsl, value: string): void {
    const n = Number(value);
    if (part === 'h') this.hue.set(n);
    else if (part === 's') this.sat.set(n);
    else this.light.set(n);
    this.markCustom();
  }

  onNativeColor(hex: string): void {
    const { h, s, l } = hexToHsl(hex);
    this.hue.set(h);
    this.sat.set(s);
    this.light.set(l);
    this.markCustom();
  }

  addSelected(): void {
    const shade = this.selectedShade() ?? this.nearest();
    if (shade) this.addToCart.emit(shade);
  }

  /** Pasa de tono del catálogo a color libre, conservando el acabado que se veía. */
  private markCustom(): void {
    const current = this.selectedShade();
    if (!current) return;
    if (this.finishOverride() === null) this.finishOverride.set(current.finish);
    this.selectedShade.set(null);
  }

  async start(): Promise<void> {
    this.status.set('loading');
    try {
      // Modelo y cámara en paralelo.
      const [, stream] = await Promise.all([
        this.landmarker.init(),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        }),
      ]);
      this.stream = stream;

      const video = this.videoRef().nativeElement;
      video.srcObject = stream;
      await video.play();

      const canvas = this.canvasRef().nativeElement;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      this.landmarker.reset();
      this.running = true;
      this.status.set('running');

      // El loop corre fuera de Angular: evita change detection en cada frame.
      this.zone.runOutsideAngular(() => (this.rafId = requestAnimationFrame(this.loop)));
    } catch (err) {
      this.stop();
      this.errorMessage.set(this.messageFor(err));
      this.status.set('error');
    }
  }

  private readonly loop = (): void => {
    if (!this.running) return;

    const video = this.videoRef().nativeElement;
    const canvas = this.canvasRef().nativeElement;
    const ctx = canvas.getContext('2d');

    if (ctx && video.readyState >= 2) {
      const lips = this.landmarker.detect(video);
      this.renderer.render(ctx, video, lips, this.activeHex(), this.activeFinish(), this.intensity());
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  private stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  ngOnDestroy(): void {
    this.stop();
    this.landmarker.dispose();
  }

  private messageFor(err: unknown): string {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError') return 'Necesitamos permiso para usar la cámara.';
    if (name === 'NotFoundError') return 'No se encontró ninguna cámara.';
    if (!window.isSecureContext) return 'La cámara requiere HTTPS.';
    return 'No se pudo iniciar el probador. Intenta de nuevo.';
  }
}