import { Injectable } from '@angular/core';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { LIP_INNER, LIP_OUTER, LipPolygons } from '../models/lip-landmarks';
import { Point } from '../models/lipstick.model';

// IMPORTANTE: la versión del WASM debe coincidir con la de @mediapipe/tasks-vision
// instalada en package.json. Para producción conviene alojar ambos archivos
// (wasm y .task) en tu propio dominio / Cloudflare R2 en vez de usar CDN.
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

/** Peso del frame nuevo en el suavizado exponencial (1 = sin suavizado). */
const SMOOTHING = 0.55;

@Injectable({ providedIn: 'root' })
export class FaceLandmarkerService {
  private landmarker: FaceLandmarker | null = null;
  private loading: Promise<void> | null = null;

  private lastVideoTime = -1;
  private lastResult: LipPolygons | null = null;
  private prevOuter: Point[] | null = null;
  private prevInner: Point[] | null = null;

  /** Carga diferida: MediaPipe solo se descarga cuando se abre el probador. */
  init(): Promise<void> {
    if (this.landmarker) return Promise.resolve();
    this.loading ??= this.load().catch((err) => {
      this.loading = null; // permite reintentar
      throw err;
    });
    return this.loading;
  }

  private async load(): Promise<void> {
    const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);

    const create = (delegate: 'GPU' | 'CPU') =>
      FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      });

    try {
      this.landmarker = await create('GPU');
    } catch {
      this.landmarker = await create('CPU');
    }
  }

  /**
   * Devuelve los contornos de los labios del frame actual, o null si no hay cara.
   * Si el frame de video no cambió desde la última llamada, reutiliza el resultado.
   */
  detect(video: HTMLVideoElement): LipPolygons | null {
    if (!this.landmarker) return null;
    if (video.currentTime === this.lastVideoTime) return this.lastResult;
    this.lastVideoTime = video.currentTime;

    const result = this.landmarker.detectForVideo(video, performance.now());
    const face = result.faceLandmarks[0];

    if (!face) {
      this.prevOuter = this.prevInner = null;
      return (this.lastResult = null);
    }

    const outer = this.smooth(LIP_OUTER.map((i) => ({ x: face[i].x, y: face[i].y })), this.prevOuter);
    const inner = this.smooth(LIP_INNER.map((i) => ({ x: face[i].x, y: face[i].y })), this.prevInner);
    this.prevOuter = outer;
    this.prevInner = inner;

    return (this.lastResult = { outer, inner });
  }

  /** Reinicia el estado temporal (al detener y volver a iniciar la cámara). */
  reset(): void {
    this.lastVideoTime = -1;
    this.lastResult = null;
    this.prevOuter = this.prevInner = null;
  }

  dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
    this.loading = null;
    this.reset();
  }

  private smooth(next: Point[], prev: Point[] | null): Point[] {
    if (!prev) return next;
    return next.map((p, i) => ({
      x: prev[i].x + (p.x - prev[i].x) * SMOOTHING,
      y: prev[i].y + (p.y - prev[i].y) * SMOOTHING,
    }));
  }
}