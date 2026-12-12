import { ANCHO_LOGICO } from './constantes'
import { bordeCajon, type Geometria } from './geometria'
import type { PuntoCajon, Vec3 } from './tipos'

/**
 * Proyección 2.5D artística, no una cámara física.
 *
 * Con perspectiva real, 18 m de cancha producen escalas tan dispares entre el
 * lanzamiento y el cajón que el tejo sale gigante y la parábola se va de pantalla.
 * Acá se decide directamente dónde queda cada cosa: el cajón arriba, el lanzamiento
 * abajo, y una compresión de altura que mantiene el arco dentro del encuadre.
 * La física del mundo sigue siendo real; solo cambia cómo se mira.
 *
 * La referencia de profundidad es la distancia de la cancha del día, no una constante:
 * así el cajón se dibuja siempre en el mismo lugar de la pantalla aunque hoy esté a
 * 16,5 m y mañana a 20. Lo que cambia con la distancia es la física, no el encuadre.
 */

/** Controla cuánto se juntan las cosas al fondo. Más bajo, más perspectiva. */
const K = 12
/** Tamaño del cajón en pantalla a la distancia de referencia. */
const ESCALA_REFERENCIA = 300
const DISTANCIA_REFERENCIA = 18
const Y_LANZAMIENTO = 0.88
const Y_CAJON = 0.34

/**
 * La parábola real sube casi 5 m: sin comprimir se sale por arriba. El factor crece
 * hasta 1 al llegar al cajón para que el impacto caiga exactamente donde está dibujado,
 * y el tramo de transición es tan corto que se lee como una caída más pronunciada.
 */
const FACTOR_ALTURA_BASE = 0.125
const EXP_TRANSICION = 10
/** Alto lógico sobre el que se calibró la compresión: 1000x1778 es un 16:9 en vertical. */
const ALTO_REFERENCIA = 1778

export type Proyeccion = { x: number; y: number; escala: number }

/** 0 en el punto de lanzamiento, 1 en el centro del cajón. */
export function progresoVisual(z: number, geo: Geometria): number {
  'worklet'
  const t = z / (z + K) / (geo.distancia / (geo.distancia + K))
  return t < 0 ? 0 : t > 1.15 ? 1.15 : t
}

/**
 * Escala en pantalla a esa profundidad.
 *
 * El cajón NO se dibuja del mismo tamaño a toda distancia: una cancha de 20 m se ve
 * más chica que una de 16,5. Además de ser lo natural, es lo que mantiene el arco
 * dentro del encuadre — con elevación fija la parábola crece con la distancia, y si
 * la escala no acompaña, el tejo se va por arriba de la pantalla por más que se
 * comprima la altura. Se midió: con escala fija no hay compresión que alcance.
 */
export function escalaEn(z: number, geo: Geometria): number {
  'worklet'
  const enCajon = (ESCALA_REFERENCIA * DISTANCIA_REFERENCIA) / geo.distancia
  return (enCajon * (geo.distancia + K)) / (z + K)
}

function factorAltura(t: number, alto: number): number {
  'worklet'
  // El arco se mide en píxeles por metro, que no dependen del alto de la pantalla;
  // el suelo, en cambio, es una fracción de ese alto. Sin escalar la compresión, una
  // pantalla más cuadrada (una tablet 4:3) se come el tejo por arriba.
  const base = (FACTOR_ALTURA_BASE * alto) / ALTO_REFERENCIA
  return base + (1 - base) * Math.pow(t, EXP_TRANSICION)
}

/** Altura en pantalla del suelo a esa profundidad. */
export function sueloEn(z: number, alto: number, geo: Geometria): number {
  'worklet'
  const t = progresoVisual(z, geo)
  return alto * (Y_LANZAMIENTO + (Y_CAJON - Y_LANZAMIENTO) * t)
}

export function proyectar(p: Vec3, alto: number, geo: Geometria): Proyeccion {
  'worklet'
  const t = progresoVisual(p.z, geo)
  const escala = escalaEn(p.z, geo)
  const base = alto * (Y_LANZAMIENTO + (Y_CAJON - Y_LANZAMIENTO) * t)
  return {
    x: ANCHO_LOGICO / 2 + p.x * escala,
    y: base - p.y * escala * factorAltura(t, alto),
    escala,
  }
}

/**
 * Proyecta un punto de la superficie del cajón. Se usa para todo lo que vive sobre
 * la arcilla —bocín, mechas, marcas de impacto— para que caiga exactamente donde
 * está dibujado el cajón y no cerca.
 */
export function proyectarCajon(p: PuntoCajon, alto: number, geo: Geometria): Proyeccion {
  'worklet'
  return proyectar(
    {
      x: p.u,
      y: p.v * Math.sin(geo.inclinacion),
      z: bordeCajon(geo) + p.v * Math.cos(geo.inclinacion),
    },
    alto,
    geo,
  )
}

/**
 * Cuánto se aplasta en pantalla una medida tomada a lo largo de la pendiente.
 * Un círculo sobre la arcilla se ve como elipse: esto da la relación de sus ejes.
 */
export function compresionPendiente(
  v: number,
  radio: number,
  alto: number,
  geo: Geometria,
): number {
  'worklet'
  const arriba = proyectarCajon({ u: 0, v: v + radio }, alto, geo)
  const abajo = proyectarCajon({ u: 0, v: v - radio }, alto, geo)
  const alturaEnPantalla = Math.abs(abajo.y - arriba.y) / 2
  const anchoEnPantalla = radio * proyectarCajon({ u: 0, v }, alto, geo).escala
  return anchoEnPantalla === 0 ? 1 : alturaEnPantalla / anchoEnPantalla
}
