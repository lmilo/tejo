/**
 * PRNG determinista. La cancha del día sale de la fecha, así que todos los
 * jugadores ven el mismo reto sin que exista un servidor que se los reparta.
 */
export function mulberry32(semilla: number) {
  'worklet'
  let a = semilla >>> 0
  return function siguiente() {
    'worklet'
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** YYYYMMDD en hora local: el reto cambia a medianoche del jugador, no en UTC. */
export function semillaDelDia(fecha = new Date()): number {
  const y = fecha.getFullYear()
  const m = fecha.getMonth() + 1
  const d = fecha.getDate()
  return y * 10000 + m * 100 + d
}

/** Número de cancha correlativo desde el lanzamiento del juego, para el share. */
export function numeroDeCancha(fecha = new Date()): number {
  const origen = Date.UTC(2026, 0, 1)
  const hoy = Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())
  // Un reloj puesto antes del origen daba "CANCHA #-12" en el HUD.
  return Math.max(1, Math.floor((hoy - origen) / 86400000) + 1)
}
