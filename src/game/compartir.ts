import { NOMBRE_JUGADA, NOMBRE_REGLA, puntajeRonda, resolverMano } from './puntaje'
import type { Cancha, Lanzamiento } from './tipos'

/**
 * Texto que el jugador manda al grupo. Es el canal de distribución del juego, no un
 * extra: lo que se comparte tiene que dar ganas de responder "a ver, dejame probar".
 *
 * Dos reglas:
 * - **No revela la solución.** Dice qué sacaste, nunca dónde estaban las mechas ni a
 *   qué distancia hay que apuntar. Si el share resolviera la cancha, nadie la jugaría.
 * - **Los emojis se usan acá y solo acá.** En el juego todo se dibuja; en WhatsApp el
 *   texto es plano y no controlamos el render, así que la fila de símbolos es la única
 *   forma de que el resultado se lea de un vistazo.
 */

const SIMBOLO = {
  monona: '🟠',
  embocinada: '🟡',
  mecha: '🔴',
  mano: '⚪',
  /** Quedó en la arcilla sin sumar: no es lo mismo que irse al piso, y se nota. */
  arcilla: '🟤',
  nada: '⬛',
} as const

const NOMBRE_AMBIENTE_CORTO: Record<Cancha['ambiente'], string> = {
  noche: 'Noche',
  atardecer: 'Atardecer',
  luna: 'Luna llena',
  lluvia: 'Lluvia',
  niebla: 'Neblina',
}

export function filaDeResultados(lanzamientos: Lanzamiento[]): string {
  const mano = resolverMano(lanzamientos)
  return lanzamientos
    .map((l, i) => {
      if (l.jugada !== 'nada') return SIMBOLO[l.jugada]
      if (i === mano) return SIMBOLO.mano
      return l.resultado.tipo === 'cajon' ? SIMBOLO.arcilla : SIMBOLO.nada
    })
    .join(' ')
}

export function textoParaCompartir(cancha: Cancha, lanzamientos: Lanzamiento[]): string {
  const puntos = puntajeRonda(lanzamientos)
  const titulo = cancha.numero > 0 ? `Tejo · Cancha #${cancha.numero}` : 'Tejo'

  const condiciones = [
    NOMBRE_AMBIENTE_CORTO[cancha.ambiente],
    `${cancha.geometria.distancia.toFixed(1).replace('.', ',')} m`,
  ]
  if (cancha.regla !== 'ninguna') condiciones.push(NOMBRE_REGLA[cancha.regla])

  const lineas = [
    `${titulo} — ${puntos} ${puntos === 1 ? 'punto' : 'puntos'}`,
    '',
    filaDeResultados(lanzamientos),
    '',
    condiciones.join(' · '),
  ]

  const mejor = mejorJugada(lanzamientos)
  if (mejor) lineas.push(mejor)

  return lineas.join('\n')
}

/** La jugada más alta de la ronda, para que el share tenga algo que presumir. */
function mejorJugada(lanzamientos: Lanzamiento[]): string | null {
  const orden: Lanzamiento['jugada'][] = ['monona', 'embocinada', 'mecha']
  for (const jugada of orden) {
    const cuantas = lanzamientos.filter((l) => l.jugada === jugada).length
    if (cuantas > 0) {
      return cuantas > 1
        ? `${cuantas} ${NOMBRE_JUGADA[jugada].toLowerCase()}s en la ronda`
        : `${NOMBRE_JUGADA[jugada]} en el tejo ${lanzamientos.findIndex((l) => l.jugada === jugada) + 1}`
    }
  }
  return null
}
