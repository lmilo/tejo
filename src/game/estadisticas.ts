import type { Ambiente, Jugada, Lanzamiento, ReglaDia } from './tipos'

/**
 * Todo lo que el jugador acumula a lo largo de su historia con el juego.
 *
 * Va separado del progreso "de sesión" (racha, cancha de hoy) porque responde otra
 * pregunta: no "¿qué me falta hoy?" sino "¿qué tan bueno soy?". Sin esto el juego
 * solo tiene récord y racha, y ninguno de los dos cuenta una historia.
 */
export type Estadisticas = {
  tejosLanzados: number
  /** Tejos que quedaron en la arcilla, hayan puntuado o no. */
  tejosEnCajon: number
  mechas: number
  embocinadas: number
  mononas: number
  /** Puntos sumados de por vida. No es el saldo: eso se gasta en la tienda. */
  puntosDeVida: number
  canchasJugadas: number
  diasJugados: number
}

export const ESTADISTICAS_VACIAS: Estadisticas = {
  tejosLanzados: 0,
  tejosEnCajon: 0,
  mechas: 0,
  embocinadas: 0,
  mononas: 0,
  puntosDeVida: 0,
  canchasJugadas: 0,
  diasJugados: 0,
}

/** Una partida guardada en el ranking, con lo suficiente para reconstruir qué pasó. */
export type PartidaGuardada = {
  /** YYYYMMDD del día en que se jugó. */
  dia: number
  puntaje: number
  modo: 'diario' | 'libre'
  numero: number
  jugadas: Jugada[]
  ambiente: Ambiente
  regla: ReglaDia
  distancia: number
}

export const TOPE_RANKING = 10

/**
 * Suma una ronda a las estadísticas. `tejosLanzados` cuenta los que se soltaron, no
 * los que valieron: el porcentaje de acierto pierde todo sentido si el denominador
 * ignora los fallos.
 */
export function sumarRonda(
  stats: Estadisticas,
  lanzamientos: Lanzamiento[],
  puntaje: number,
  esDiario: boolean,
): Estadisticas {
  let enCajon = 0
  let mechas = 0
  let embocinadas = 0
  let mononas = 0

  for (const l of lanzamientos) {
    if (l.resultado.tipo === 'cajon') enCajon++
    if (l.jugada === 'mecha') mechas++
    if (l.jugada === 'embocinada') embocinadas++
    if (l.jugada === 'monona') mononas++
  }

  return {
    tejosLanzados: stats.tejosLanzados + lanzamientos.length,
    tejosEnCajon: stats.tejosEnCajon + enCajon,
    mechas: stats.mechas + mechas,
    embocinadas: stats.embocinadas + embocinadas,
    mononas: stats.mononas + mononas,
    puntosDeVida: stats.puntosDeVida + Math.max(0, puntaje),
    canchasJugadas: stats.canchasJugadas + 1,
    diasJugados: stats.diasJugados + (esDiario ? 1 : 0),
  }
}

/** Porcentaje de tejos que quedaron en el cajón, 0 si todavía no se lanzó ninguno. */
export function porcentajeEnCajon(stats: Estadisticas): number {
  if (stats.tejosLanzados === 0) return 0
  return Math.round((stats.tejosEnCajon / stats.tejosLanzados) * 100)
}

/** Porcentaje de tejos que sumaron puntos por sí mismos (mecha, embocinada o moñona). */
export function porcentajeDeAcierto(stats: Estadisticas): number {
  if (stats.tejosLanzados === 0) return 0
  const aciertos = stats.mechas + stats.embocinadas + stats.mononas
  return Math.round((aciertos / stats.tejosLanzados) * 100)
}

export function promedioPorCancha(stats: Estadisticas): number {
  if (stats.canchasJugadas === 0) return 0
  return Math.round((stats.puntosDeVida / stats.canchasJugadas) * 10) / 10
}

/**
 * Mete una partida en el ranking y devuelve la lista recortada.
 * Empates: gana la más vieja, para que el ranking no baile con cada partida repetida.
 */
export function ubicarEnRanking(
  ranking: PartidaGuardada[],
  partida: PartidaGuardada,
): PartidaGuardada[] {
  if (partida.puntaje <= 0) return ranking
  return [...ranking, partida]
    .sort((a, b) => b.puntaje - a.puntaje || a.dia - b.dia)
    .slice(0, TOPE_RANKING)
}

/** Qué puesto ocuparía, o -1 si no entra. Sirve para avisarlo al cerrar la ronda. */
export function puestoEnRanking(ranking: PartidaGuardada[], puntaje: number): number {
  if (puntaje <= 0) return -1
  const mejores = ranking.filter((p) => p.puntaje >= puntaje).length
  return mejores < TOPE_RANKING ? mejores : -1
}
