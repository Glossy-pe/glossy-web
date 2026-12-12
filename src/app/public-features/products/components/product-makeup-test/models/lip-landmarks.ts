import { Point } from './lipstick.model';

/**
 * Índices del MediaPipe Face Landmarker (malla de 478 puntos) que
 * rodean los labios, en orden de recorrido (contorno cerrado).
 *
 * Posiciones útiles dentro de cada arreglo:
 *  - [0]  comisura izquierda   - [10] comisura derecha
 *  - [5]  centro labio superior - [15] centro labio inferior
 */
export const LIP_OUTER: readonly number[] = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291,
  375, 321, 405, 314, 17, 84, 181, 91, 146,
];

export const LIP_INNER: readonly number[] = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308,
  324, 318, 402, 317, 14, 87, 178, 88, 95,
];

/** Contornos de los labios en coordenadas normalizadas (0..1). */
export interface LipPolygons {
  outer: Point[];
  inner: Point[];
}