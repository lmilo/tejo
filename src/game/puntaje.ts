import { distanciaAlBocin } from './fisica'
import type { Cancha, Jugada, Lanzamiento, ReglaDia, ResultadoImpacto } from './tipos'

/**
 * Reglas reales del tejo, más el modificador del día encima. La mano se resuelve al
 * cerrar la ronda, porque depende de cómo quedaron todos los tejos.
 */
export const PUNTOS: Record<Jugada, number> = {
  mano: 1,
  mecha: 3,
  embocinada: 6,
  monona: 9,
  nada: 0,
}

export const NOMBRE_JUGADA: Record<Jugada, string> = {
  mano: 'Mano',
  mecha: 'Mecha',
  embocinada: 'Embocinada',
  monona: 'Moñona',
  nada: '',
}

export const NOMBRE_REGLA: Record<ReglaDia, string> = {
  ninguna: '',
  'mechas-dobles': 'Noche de mechas',
  'punteria-fina': 'Puntería fina',
  'un-tejo': 'Un solo tejo',
  racha: 'Racha',
  'mecha-dorada': 'Mecha dorada',
}

export const DETALLE_REGLA: Record<ReglaDia, string> = {
  ninguna: '',
  'mechas-dobles': 'Las mechas valen doble, el bocín la mitad',
  'punteria-fina': 'Bocín más pequeño, embocinar vale 10',
  'un-tejo': 'Un tejo, una oportunidad, puntaje triple',
  racha: 'Cada acierto seguido multiplica el siguiente',
  'mecha-dorada': 'Una mecha vale el triple',
}

/** Estado que arrastra la ronda y que algunas reglas necesitan. */
export type Contexto = { racha: number }

export const CONTEXTO_INICIAL: Contexto = { racha: 0 }

export function evaluar(
  resultado: ResultadoImpacto,
  cancha: Cancha,
  contexto: Contexto = CONTEXTO_INICIAL,
): Lanzamiento {
  const distancia = distanciaAlBocin(resultado, cancha.geometria)

  if (resultado.tipo !== 'cajon') {
    return { resultado, jugada: 'nada', puntos: 0, distanciaBocin: distancia }
  }

  const regla = cancha.regla
  const detonadas = resultado.mechasDetonadas
  const dorada = detonadas.some((i) => cancha.mechas[i]?.dorada)

  const valorMecha = regla === 'mechas-dobles' ? PUNTOS.mecha * 2 : PUNTOS.mecha
  const valorBocin =
    regla === 'mechas-dobles'
      ? PUNTOS.embocinada / 2
      : regla === 'punteria-fina'
        ? 10
        : PUNTOS.embocinada

  let jugada: Jugada = 'nada'
  let puntos = 0

  if (resultado.enBocin && detonadas.length > 0) {
    jugada = 'monona'
    puntos = valorBocin + valorMecha * detonadas.length
  } else if (resultado.enBocin) {
    jugada = 'embocinada'
    puntos = valorBocin
  } else if (detonadas.length > 0) {
    jugada = 'mecha'
    // Cada mecha que revienta cuenta: pegarle a dos es raro y merece el doble.
    puntos = valorMecha * detonadas.length
  }

  if (dorada) puntos *= 3
  if (regla === 'racha' && puntos > 0) puntos *= 1 + contexto.racha
  if (regla === 'un-tejo') puntos *= 3

  return { resultado, jugada, puntos, distanciaBocin: distancia }
}

/** Cómo queda la racha después de este lanzamiento. */
export function siguienteContexto(contexto: Contexto, l: Lanzamiento): Contexto {
  return { racha: l.jugada === 'nada' ? 0 : contexto.racha + 1 }
}

/**
 * Índice del tejo que se lleva la mano, o -1 si ninguno quedó en el cajón.
 * La mano no se acumula con la jugada del mismo tejo: si ya embocinó, no suma aparte.
 */
export function resolverMano(lanzamientos: Lanzamiento[]): number {
  let mejor = -1
  let menor = Infinity
  for (let i = 0; i < lanzamientos.length; i++) {
    const l = lanzamientos[i]
    if (l.resultado.tipo !== 'cajon') continue
    if (l.distanciaBocin < menor) {
      menor = l.distanciaBocin
      mejor = i
    }
  }
  return mejor
}

export function puntajeRonda(lanzamientos: Lanzamiento[]): number {
  const total = lanzamientos.reduce((suma, l) => suma + l.puntos, 0)
  const mano = resolverMano(lanzamientos)
  const sumaMano = mano >= 0 && lanzamientos[mano].jugada === 'nada' ? PUNTOS.mano : 0
  return total + sumaMano
}
