import {
  ANCHO_CAJON,
  DISTANCIA_CAJON,
  INCLINACION_CAJON,
  LARGO_CAJON,
  RADIO_BOCIN,
} from './constantes'

/**
 * La cancha dejó de ser fija: cada día puede tener otra distancia, otra inclinación
 * y otro tamaño de cajón. Por eso la geometría viaja como dato en vez de vivir en
 * constantes de módulo — y por eso las funciones de física y cámara la reciben.
 *
 * No se usa estado global mutable a propósito: los worklets capturan por valor al
 * crearse, así que un módulo con estado daría valores viejos en el hilo de UI.
 */
export type Geometria = {
  distancia: number
  inclinacion: number
  ancho: number
  largo: number
  radioBocin: number
}

export const GEOMETRIA_BASE: Geometria = {
  distancia: DISTANCIA_CAJON,
  inclinacion: INCLINACION_CAJON,
  ancho: ANCHO_CAJON,
  largo: LARGO_CAJON,
  radioBocin: RADIO_BOCIN,
}

/** Distancia al borde inferior del cajón; el centro de la superficie queda en `distancia`. */
export function bordeCajon(geo: Geometria): number {
  'worklet'
  return geo.distancia - (geo.largo / 2) * Math.cos(geo.inclinacion)
}
