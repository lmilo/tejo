import type { Obstaculo } from './tipos'

/**
 * Franjas de profundidad para dibujar el tejo intercalado con los obstáculos.
 *
 * Devuelve una franja más que obstáculos, en el mismo orden en que hay que pintar:
 * franja[0], obstáculo[0], franja[1], obstáculo[1], … franja[n]. Cada copia del tejo
 * se muestra solo cuando `zMin < z <= zMax`, así que exactamente una está visible en
 * cada momento y el jugador ve un único tejo que se esconde detrás de los palos.
 *
 * La propiedad que tiene que cumplirse siempre: las franjas cubren toda la recta de
 * profundidad sin huecos ni solapes. Un hueco haría desaparecer el tejo en pleno
 * vuelo; un solape lo dibujaría dos veces.
 */
export type Franja = { zMax: number; zMin: number }

export function franjasDeOclusion(obstaculos: Obstaculo[]): Franja[] {
  // De más lejano a más cercano: es el orden en que hay que pintarlos para que los
  // de adelante tapen a los de atrás.
  const ordenados = [...obstaculos].sort((a, b) => b.z - a.z)

  const franjas: Franja[] = ordenados.map((o, i) => ({
    zMax: i === 0 ? Infinity : ordenados[i - 1].z,
    zMin: o.z,
  }))

  franjas.push({
    zMax: ordenados.length > 0 ? ordenados[ordenados.length - 1].z : Infinity,
    zMin: -Infinity,
  })

  return franjas
}

/** Obstáculos ya ordenados como se dibujan, para intercalar con las franjas. */
export function obstaculosOrdenados(obstaculos: Obstaculo[]): Obstaculo[] {
  return [...obstaculos].sort((a, b) => b.z - a.z)
}
