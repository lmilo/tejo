import type { Geometria } from './geometria'

export type Vec3 = { x: number; y: number; z: number }

export type EstadoTejo = {
  pos: Vec3
  vel: Vec3
  /** Ángulo de giro acumulado, solo para el render. */
  giro: number
}

/** Coordenadas sobre la superficie del cajón: u lateral, v a lo largo de la pendiente. */
export type PuntoCajon = { u: number; v: number }

export type Mecha = {
  /** Posición sobre el cajón. */
  punto: PuntoCajon
  detonada: boolean
  /** La dorada vale el triple. Solo aparece con la regla del día que la habilita. */
  dorada: boolean
}

/**
 * Estorbos del camino. No son reglamentarios en una cancha real, y esa es justamente
 * la licencia que se tomó: obligan a leer la trayectoria antes de tirar en vez de
 * repetir el mismo arrastre todos los días.
 */
export type Obstaculo =
  /** Vertical, bloquea una franja lateral: rodearlo cuesta perder el centro del cajón. */
  | { tipo: 'poste'; z: number; u: number; ancho: number; alto: number }
  /** Horizontal: se pasa por encima o por debajo, y cada opción cae en un lado distinto. */
  | { tipo: 'viga'; z: number; altura: number; grosor: number }

/** Hora y clima. Cambian la paleta completa y algo de la jugabilidad. */
export type Ambiente = 'noche' | 'atardecer' | 'niebla' | 'luna' | 'lluvia'

/** Cómo se reparten las mechas sobre el cajón. */
export type Disposicion = 'anillo' | 'cruz' | 'racimo' | 'solitaria' | 'seis'

/** El modificador del día: lo que cambia cómo se juega, no cómo se ve. */
export type ReglaDia =
  | 'ninguna'
  | 'mechas-dobles'
  | 'punteria-fina'
  | 'un-tejo'
  | 'racha'
  | 'mecha-dorada'

export type Cancha = {
  numero: number
  mechas: Mecha[]
  /** Positivo empuja a la derecha. */
  viento: number
  geometria: Geometria
  ambiente: Ambiente
  disposicion: Disposicion
  regla: ReglaDia
  obstaculos: Obstaculo[]
  tejos: number
  /**
   * Cancha comprada en la tienda, si el jugador equipó alguna. Solo cambia la paleta
   * —no la geometría, ni el viento, ni las reglas— y solo se aplica en modo libre:
   * si cada quien viera la del día distinta, dejaría de ser el mismo reto para todos.
   */
  decorado?: string
}

export type ResultadoImpacto =
  | { tipo: 'corto'; distanciaFaltante: number }
  /** Cruzó el plano del cajón por encima del borde. Lleva el punto salvo por timeout. */
  | { tipo: 'largo'; punto?: PuntoCajon }
  | { tipo: 'fuera'; punto: PuntoCajon }
  | { tipo: 'obstaculo'; indice: number; punto: Vec3 }
  | { tipo: 'cajon'; punto: PuntoCajon; enBocin: boolean; mechasDetonadas: number[] }

export type Jugada = 'mano' | 'mecha' | 'embocinada' | 'monona' | 'nada'

export type Lanzamiento = {
  resultado: ResultadoImpacto
  jugada: Jugada
  puntos: number
  /** Distancia al centro del bocín, para resolver la mano al final de la ronda. */
  distanciaBocin: number
}

export type FaseJuego = 'apuntando' | 'volando' | 'resolviendo' | 'fin'
