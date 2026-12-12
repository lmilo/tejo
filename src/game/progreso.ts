import AsyncStorage from '@react-native-async-storage/async-storage'

import { semillaDelDia } from './aleatorio'
import {
  ESTADISTICAS_VACIAS,
  sumarRonda,
  ubicarEnRanking,
  type Estadisticas,
  type PartidaGuardada,
} from './estadisticas'
import { EQUIPADOS_INICIALES, type Equipados } from './tienda'
import type { Cancha, Lanzamiento } from './tipos'

/**
 * Todo lo que el juego recuerda del jugador. Vive solo en el teléfono.
 */

const CLAVE = 'tejo.progreso.v3'
const CLAVE_VIEJA = 'tejo.progreso.v2'

export type ResultadoDiario = {
  /** Semilla del día jugado, en formato YYYYMMDD. */
  dia: number
  puntaje: number
  /** Fila de símbolos ya resuelta, para poder compartir sin rejugar. */
  fila: string
}

export type Progreso = {
  rondas: number
  /**
   * Separados a propósito: un récord hecho en modo libre —con arco completo y marca
   * de aterrizaje— no es comparable con uno de la cancha del día, que se juega a
   * ciegas. Mezclarlos convertía el récord en un número sin significado.
   */
  mejorDiario: number
  mejorLibre: number
  racha: number
  mejorRacha: number
  diario: ResultadoDiario | null
  stats: Estadisticas
  /**
   * Puntos disponibles para gastar en la tienda.
   *
   * Solo los suma la cancha del día. El modo libre no paga: es donde se practica,
   * y si pagara, cualquiera se compraría el catálogo entero en una tarde de rondas
   * fáciles y el reto diario dejaría de importar.
   */
  saldo: number
  comprados: string[]
  equipados: Equipados
  ranking: PartidaGuardada[]
}

export const PROGRESO_INICIAL: Progreso = {
  rondas: 0,
  mejorDiario: 0,
  mejorLibre: 0,
  racha: 0,
  mejorRacha: 0,
  diario: null,
  stats: ESTADISTICAS_VACIAS,
  saldo: 0,
  comprados: [],
  equipados: EQUIPADOS_INICIALES,
  ranking: [],
}

function numero(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

function normalizar(datos: Record<string, unknown>): Progreso {
  const stats = (datos.stats ?? {}) as Partial<Estadisticas>
  return {
    rondas: numero(datos.rondas),
    // Los guardados viejos traían un solo `mejorRonda`: se hereda como el de libre,
    // que es donde casi seguro se hizo.
    mejorDiario: numero(datos.mejorDiario),
    mejorLibre: numero(datos.mejorLibre) || numero(datos.mejorRonda),
    racha: numero(datos.racha),
    mejorRacha: numero(datos.mejorRacha),
    diario: (datos.diario as ResultadoDiario | null) ?? null,
    stats: {
      tejosLanzados: numero(stats.tejosLanzados),
      tejosEnCajon: numero(stats.tejosEnCajon),
      mechas: numero(stats.mechas),
      embocinadas: numero(stats.embocinadas),
      mononas: numero(stats.mononas),
      puntosDeVida: numero(stats.puntosDeVida),
      canchasJugadas: numero(stats.canchasJugadas) || numero(datos.rondas),
      diasJugados: numero(stats.diasJugados),
    },
    saldo: numero(datos.saldo),
    // `compradas`/`equipada` son del formato anterior, cuando solo había canchas.
    comprados: Array.isArray(datos.comprados)
      ? (datos.comprados as string[])
      : Array.isArray(datos.compradas)
        ? (datos.compradas as string[])
        : [],
    equipados: {
      ...EQUIPADOS_INICIALES,
      ...((datos.equipados as Partial<Equipados>) ?? {}),
      ...(typeof datos.equipada === 'string' ? { cancha: datos.equipada } : {}),
    },
    ranking: Array.isArray(datos.ranking) ? (datos.ranking as PartidaGuardada[]) : [],
  }
}

export async function leerProgreso(): Promise<Progreso> {
  try {
    const crudo = await AsyncStorage.getItem(CLAVE)
    if (crudo) return normalizar(JSON.parse(crudo))

    // Migración desde el formato anterior: nadie pierde su racha por actualizar.
    const viejo = await AsyncStorage.getItem(CLAVE_VIEJA)
    if (viejo) return normalizar(JSON.parse(viejo))

    return PROGRESO_INICIAL
  } catch {
    // Un storage corrupto no puede impedir jugar.
    return PROGRESO_INICIAL
  }
}

export async function guardarProgreso(p: Progreso): Promise<void> {
  try {
    await AsyncStorage.setItem(CLAVE, JSON.stringify(p))
  } catch {
    // Perder el progreso es molesto; perder la partida en curso es peor.
  }
}

export function yaJugoHoy(p: Progreso, fecha = new Date()): boolean {
  return p.diario?.dia === semillaDelDia(fecha)
}

/**
 * Cierra una ronda y devuelve el progreso actualizado. Es una sola función a
 * propósito: antes esto vivía repartido en el componente y cada regla nueva —racha,
 * saldo, ranking— era otra oportunidad de olvidarse de un caso.
 *
 * `continuacion` es el tejo extra por anuncio: la misma cancha, no una ronda nueva.
 * Sin esa distinción se contaba doble todo, del progreso al saldo.
 */
export function cerrarRonda(
  p: Progreso,
  datos: {
    lanzamientos: Lanzamiento[]
    puntaje: number
    cancha: Cancha
    esDiario: boolean
    continuacion: boolean
    fila: string
    fecha?: Date
  },
): Progreso {
  const { lanzamientos, puntaje, cancha, esDiario, continuacion, fila } = datos
  const fecha = datos.fecha ?? new Date()
  const dia = semillaDelDia(fecha)

  let siguiente: Progreso = continuacion
    ? p
    : {
        ...p,
        rondas: p.rondas + 1,
        stats: sumarRonda(p.stats, lanzamientos, puntaje, esDiario),
        // Solo la cancha del día paga. Ver el comentario de `saldo`.
        saldo: p.saldo + (esDiario ? Math.max(0, puntaje) : 0),
      }

  siguiente = esDiario
    ? { ...siguiente, mejorDiario: Math.max(siguiente.mejorDiario, puntaje) }
    : { ...siguiente, mejorLibre: Math.max(siguiente.mejorLibre, puntaje) }

  siguiente = {
    ...siguiente,
    ranking: ubicarEnRanking(siguiente.ranking, {
      dia,
      puntaje,
      modo: esDiario ? 'diario' : 'libre',
      numero: cancha.numero,
      jugadas: lanzamientos.map((l) => l.jugada),
      ambiente: cancha.ambiente,
      regla: cancha.regla,
      distancia: cancha.geometria.distancia,
    }),
  }

  return esDiario ? cerrarDiario(siguiente, puntaje, fila, fecha) : siguiente
}

/**
 * Cierra la cancha del día y actualiza la racha.
 * La racha sube solo si el día anterior también se jugó; cualquier hueco la corta.
 *
 * Es idempotente por una razón concreta: el tejo extra por anuncio reabre una ronda
 * ya cerrada, y al terminarla se vuelve a cerrar el día. Sin esta guarda, la segunda
 * llamada no encuentra "ayer" en el registro —encuentra hoy— y reinicia la racha en 1.
 */
export function cerrarDiario(
  p: Progreso,
  puntaje: number,
  fila: string,
  fecha = new Date(),
): Progreso {
  const hoy = semillaDelDia(fecha)

  if (p.diario?.dia === hoy) {
    const mejora = puntaje >= p.diario.puntaje
    return {
      ...p,
      diario: {
        dia: hoy,
        puntaje: mejora ? puntaje : p.diario.puntaje,
        fila: mejora ? fila : p.diario.fila,
      },
    }
  }

  // Restar 24 h no da "ayer" en el cambio de horario de verano: da anteayer y corta
  // la racha. Colombia no tiene DST, pero el arreglo es gratis y el bug es silencioso.
  const ayer = semillaDelDia(new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() - 1))
  const racha = p.diario?.dia === ayer ? p.racha + 1 : 1

  return {
    ...p,
    diario: { dia: hoy, puntaje, fila },
    racha,
    mejorRacha: Math.max(p.mejorRacha, racha),
  }
}

/**
 * Cuánta previsualización se dibuja, de 1 (arco completo con marca de caída) a 0.25.
 * Solo aplica a la cancha del día: el modo libre es para practicar y ahí se ve todo.
 */
export function ayudaSegunProgreso(rondas: number): number {
  if (rondas <= 1) return 1
  return Math.max(0.25, 1 - (rondas - 1) * 0.14)
}
