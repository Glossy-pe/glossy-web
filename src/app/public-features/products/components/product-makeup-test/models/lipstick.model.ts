/** Acabados disponibles del labial. */
export type LipstickFinish = 'matte' | 'velvet' | 'gloss' | 'tint';

export const FINISHES: readonly LipstickFinish[] = ['matte', 'velvet', 'gloss', 'tint'];

export const FINISH_LABELS: Record<LipstickFinish, string> = {
  matte: 'Matte',
  velvet: 'Terciopelo',
  gloss: 'Gloss',
  tint: 'Tinta',
};

export interface LipstickShade {
  id: string;
  name: string;
  /** Color en formato #RRGGBB */
  hex: string;
  /** Acabado por defecto del producto; el usuario puede probar otros en el probador. */
  finish: LipstickFinish;
}

export interface Point {
  x: number;
  y: number;
}

/** Datos de ejemplo. Reemplazar por los productos reales del catálogo de Glossy. */
export const SAMPLE_SHADES: LipstickShade[] = [
  { id: 'rose', name: 'Rose Petal', hex: '#c2185b', finish: 'velvet' },
  { id: 'coral', name: 'Coral Pop', hex: '#ff6f61', finish: 'gloss' },
  { id: 'nude', name: 'Nude Silk', hex: '#b5706b', finish: 'matte' },
  { id: 'red', name: 'Classic Red', hex: '#b3122b', finish: 'matte' },
  { id: 'berry', name: 'Berry Wine', hex: '#6d1b4a', finish: 'tint' },
  { id: 'peach', name: 'Peach Tint', hex: '#f4a08a', finish: 'tint' },
];