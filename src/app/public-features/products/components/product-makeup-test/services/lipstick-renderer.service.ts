import { Injectable } from '@angular/core';
import { LipPolygons } from '../models/lip-landmarks';
import { LipstickFinish, Point } from '../models/lipstick.model';

interface FinishPreset {
  /** Capa 'color': aplica tono y saturación conservando la luminosidad del labio. */
  color: number;
  /** Capa 'multiply': da profundidad y densidad al tono. */
  multiply: number;
  /** Capa opaca (source-over): aplana brillos y textura natural del labio. */
  cover: number;
  /** Desenfoque del borde, como fracción del ancho de la boca. */
  blur: number;
  /** Brillo especular en el centro del labio inferior. */
  gloss: number;
  /** Brillo especular en el centro del labio superior. */
  upperGloss: number;
}

/**
 * Valores iniciales: hay que afinarlos probando con tonos y pieles reales.
 *  - matte:   color denso, borde definido, brillo natural aplanado.
 *  - velvet:  como matte pero con más cobertura y borde difuso (efecto "polvo suave").
 *  - gloss:   color más translúcido + brillos especulares en ambos labios.
 *  - tint:    solo tono, sin multiply ni cobertura: se ve la textura del labio, borde muy suave.
 */
const PRESETS: Record<LipstickFinish, FinishPreset> = {
  matte: { color: 0.75, multiply: 0.25, cover: 0.12, blur: 0.01, gloss: 0, upperGloss: 0 },
  velvet: { color: 0.7, multiply: 0.2, cover: 0.3, blur: 0.022, gloss: 0, upperGloss: 0 },
  gloss: { color: 0.55, multiply: 0.12, cover: 0, blur: 0.012, gloss: 0.55, upperGloss: 0.3 },
  tint: { color: 0.5, multiply: 0, cover: 0, blur: 0.03, gloss: 0, upperGloss: 0 },
};

@Injectable({ providedIn: 'root' })
export class LipstickRendererService {
  private tint?: HTMLCanvasElement;

  /**
   * Dibuja el frame de video y aplica el labial encima.
   * El canvas se muestra espejado vía CSS, así que aquí se dibuja sin espejar.
   */
  render(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    lips: LipPolygons | null,
    hex: string,
    finish: LipstickFinish,
    intensity: number,
  ): void {
    const { width: w, height: h } = ctx.canvas;
    ctx.drawImage(video, 0, 0, w, h);
    if (!lips) return;

    const preset = PRESETS[finish];
    const outer = lips.outer.map((p) => ({ x: p.x * w, y: p.y * h }));
    const inner = lips.inner.map((p) => ({ x: p.x * w, y: p.y * h }));
    const mouthWidth = Math.hypot(outer[10].x - outer[0].x, outer[10].y - outer[0].y);
    const alpha = (v: number) => Math.min(1, v * intensity);

    // 1) Capa de color en un canvas auxiliar: labios = contorno exterior - interior.
    const tint = this.getTint(w, h);
    const tctx = tint.getContext('2d')!;
    tctx.clearRect(0, 0, w, h);
    tctx.fillStyle = hex;
    tctx.beginPath();
    this.tracePath(tctx, outer);
    this.tracePath(tctx, inner);
    tctx.fill('evenodd');

    // 2) Mezcla sobre el video con borde suave.
    //    OJO: ctx.filter no existe en Safari/iOS; allí el borde queda sin desenfocar.
    ctx.save();
    if ('filter' in ctx) ctx.filter = `blur(${Math.max(0.5, mouthWidth * preset.blur)}px)`;

    if (preset.cover > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha(preset.cover);
      ctx.drawImage(tint, 0, 0);
    }

    ctx.globalCompositeOperation = 'color';
    ctx.globalAlpha = alpha(preset.color);
    ctx.drawImage(tint, 0, 0);

    if (preset.multiply > 0) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = alpha(preset.multiply);
      ctx.drawImage(tint, 0, 0);
    }
    ctx.restore();

    // 3) Brillos especulares (solo gloss), recortados al área de los labios.
    if (preset.gloss > 0 || preset.upperGloss > 0) {
      ctx.save();
      ctx.beginPath();
      this.tracePath(ctx, outer);
      this.tracePath(ctx, inner);
      ctx.clip('evenodd');
      ctx.globalCompositeOperation = 'screen';

      const lowerX = (outer[15].x + inner[15].x) / 2;
      const lowerY = (outer[15].y + inner[15].y) / 2;
      this.drawSpot(ctx, lowerX, lowerY, mouthWidth * 0.2, 0.35, preset.gloss);

      const upperX = (outer[5].x + inner[5].x) / 2;
      const upperY = (outer[5].y + inner[5].y) / 2;
      this.drawSpot(ctx, upperX, upperY, mouthWidth * 0.12, 0.3, preset.upperGloss);
      ctx.restore();
    }
  }

  /** Mancha de luz elíptica con degradado radial. `squash` = alto/ancho de la elipse. */
  private drawSpot(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    squash: number,
    strength: number,
  ): void {
    if (strength <= 0) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(255,255,255,${strength})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }

  private getTint(w: number, h: number): HTMLCanvasElement {
    this.tint ??= document.createElement('canvas');
    if (this.tint.width !== w || this.tint.height !== h) {
      this.tint.width = w;
      this.tint.height = h;
    }
    return this.tint;
  }

  /** Curva cerrada y suave que pasa por los puntos medios (evita bordes dentados). */
  private tracePath(c: CanvasRenderingContext2D, pts: Point[]): void {
    const n = pts.length;
    const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const start = mid(pts[n - 1], pts[0]);
    c.moveTo(start.x, start.y);
    for (let i = 0; i < n; i++) {
      const m = mid(pts[i], pts[(i + 1) % n]);
      c.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
    }
    c.closePath();
  }
}