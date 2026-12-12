import { mulberry32, numeroDeCancha, semillaDelDia } from './aleatorio'
import {
  DISTANCIA_MAX,
  DISTANCIA_MIN,
  RADIO_ANILLO_MECHAS,
  TEJOS_POR_RONDA,
  VIENTO_MAX,
} from './constantes'
import { simularVuelo } from './fisica'
import { GEOMETRIA_BASE, type Geometria } from './geometria'
import type { Ambiente, Cancha, Disposicion, Mecha, Obstaculo, ReglaDia } from './tipos'

/**
 * La cancha del día se arma con rasgos combinables sorteados de la fecha. Rotar cuatro
 * triángulos no alcanza para que mañana se sienta distinto: acá cambian la luz, el
 * clima, la geometría, dónde están las mechas, qué estorba en el camino y cómo se
 * puntúa. Todo determinista, sin servidor.
 *
 * Dos reglas de diseño gobiernan el generador:
 *
 * 1. **Presupuesto de dificultad.** Cada rasgo cuesta, y la suma tiene un techo. Sin
 *    esto, tarde o temprano sale el día de niebla con dos postes, viento máximo y un
 *    solo tejo — y ese día el jugador desinstala.
 * 2. **Solución garantizada.** Con obstáculos, hay combinaciones sin respuesta posible.
 *    Se verifica por barrido y se reintenta: una cancha imposible no llega al jugador.
 */

const AMBIENTES: { valor: Ambiente; peso: number; costo: number }[] = [
  { valor: 'noche', peso: 4, costo: 0 },
  { valor: 'atardecer', peso: 2, costo: 0 },
  { valor: 'luna', peso: 2, costo: 0 },
  { valor: 'lluvia', peso: 2, costo: 1 },
  { valor: 'niebla', peso: 1, costo: 2 },
]

const DISPOSICIONES: { valor: Disposicion; peso: number; costo: number }[] = [
  { valor: 'anillo', peso: 4, costo: 0 },
  { valor: 'cruz', peso: 2, costo: 0 },
  { valor: 'seis', peso: 2, costo: -1 },
  { valor: 'racimo', peso: 2, costo: 1 },
  { valor: 'solitaria', peso: 1, costo: 2 },
]

const REGLAS: { valor: ReglaDia; peso: number; costo: number }[] = [
  { valor: 'ninguna', peso: 4, costo: 0 },
  { valor: 'mechas-dobles', peso: 3, costo: 0 },
  { valor: 'mecha-dorada', peso: 2, costo: 0 },
  { valor: 'racha', peso: 2, costo: 0 },
  { valor: 'punteria-fina', peso: 2, costo: 2 },
  { valor: 'un-tejo', peso: 1, costo: 3 },
]

const PRESUPUESTO = 4

function elegir<T extends { peso: number }>(azar: () => number, opciones: T[]): T {
  const total = opciones.reduce((s, o) => s + o.peso, 0)
  let r = azar() * total
  for (const o of opciones) {
    r -= o.peso
    if (r <= 0) return o
  }
  return opciones[opciones.length - 1]
}

function entre(azar: () => number, min: number, max: number): number {
  return min + azar() * (max - min)
}

function mechasDe(disposicion: Disposicion, azar: () => number, geo: Geometria): Mecha[] {
  const centro = { u: 0, v: geo.largo / 2 }
  const rotacion = azar() * Math.PI * 2
  const radio = RADIO_ANILLO_MECHAS * entre(azar, 0.85, 1.15)

  const enAngulos = (angulos: number[], r = radio): Mecha[] =>
    angulos.map((a) => ({
      punto: { u: centro.u + Math.cos(a) * r, v: centro.v + Math.sin(a) * r },
      detonada: false,
      dorada: false,
    }))

  const cuarto = Math.PI / 2
  switch (disposicion) {
    case 'cruz':
      return enAngulos([0, cuarto, Math.PI, 3 * cuarto])
    case 'seis':
      return enAngulos(Array.from({ length: 6 }, (_, i) => rotacion + (i * Math.PI) / 3))
    case 'racimo':
      // Tres juntas de un lado: premia leer la cancha y apuntar a un sector.
      return enAngulos([rotacion - 0.42, rotacion, rotacion + 0.42])
    case 'solitaria':
      return enAngulos([rotacion], radio * 0.8)
    default:
      return enAngulos(Array.from({ length: 4 }, (_, i) => rotacion + (i * Math.PI) / 2))
  }
}

function obstaculosDe(azar: () => number, cantidad: number, geo: Geometria): Obstaculo[] {
  const lista: Obstaculo[] = []
  for (let i = 0; i < cantidad; i++) {
    // Repartidos a lo largo del vuelo, nunca encima del cajón ni en la mano del jugador.
    const z = entre(azar, 6, geo.distancia - 5)
    if (azar() < 0.55) {
      lista.push({
        tipo: 'poste',
        z,
        u: entre(azar, -0.75, 0.75),
        ancho: entre(azar, 0.22, 0.46),
        alto: entre(azar, 3, 6),
      })
    } else {
      lista.push({
        tipo: 'viga',
        z,
        altura: entre(azar, 3.1, 4.9),
        grosor: entre(azar, 0.18, 0.34),
      })
    }
  }
  return lista
}

/**
 * ¿Existe algún lanzamiento que PUNTÚE? Barre el espacio que el dedo puede producir.
 *
 * No alcanza con llegar al cajón: un poste centrado obliga a esquivar por el costado
 * y el tejo aterriza a medio metro del centro, dentro de la arcilla pero lejos del
 * bocín y de toda mecha. Esa cancha se ve jugable, pasa cualquier chequeo de
 * aterrizaje, y es imposible de puntuar. Por eso se exige jugada, no caída.
 */
export function tieneSolucion(cancha: Cancha): boolean {
  const geo = cancha.geometria
  const mitad = (DISTANCIA_MAX - DISTANCIA_MIN) / 2
  const pasos = 22
  for (let i = 0; i <= pasos; i++) {
    const distancia = geo.distancia - mitad + (i / pasos) * mitad * 2
    for (let j = 0; j <= pasos; j++) {
      const desvio = -0.9 + (j / pasos) * 1.8
      const { resultado } = simularVuelo(
        distancia,
        desvio,
        cancha.viento,
        cancha.mechas,
        cancha.obstaculos,
        geo,
      )
      if (resultado.tipo === 'cajon' && (resultado.enBocin || resultado.mechasDetonadas.length > 0)) {
        return true
      }
    }
  }
  return false
}

export function generarCancha(semilla: number, numero: number): Cancha {
  const azar = mulberry32(semilla)

  const ambiente = elegir(azar, AMBIENTES)
  const disposicion = elegir(azar, DISPOSICIONES)
  const regla = elegir(azar, REGLAS)

  const geometria: Geometria = {
    distancia: entre(azar, 16.5, 20),
    inclinacion: entre(azar, (32 * Math.PI) / 180, (46 * Math.PI) / 180),
    ancho: entre(azar, 1.25, 1.6),
    largo: entre(azar, 1.25, 1.6),
    radioBocin:
      GEOMETRIA_BASE.radioBocin * (regla.valor === 'punteria-fina' ? 0.62 : entre(azar, 0.9, 1.1)),
  }

  const mechas = mechasDe(disposicion.valor, azar, geometria)
  if (regla.valor === 'mecha-dorada' && mechas.length > 0) {
    mechas[Math.floor(azar() * mechas.length)].dorada = true
  }

  // La lluvia trae viento; la niebla suele venir con aire quieto.
  const factorViento = ambiente.valor === 'lluvia' ? 1.4 : ambiente.valor === 'niebla' ? 0.4 : 1
  const viento = (azar() * 2 - 1) * VIENTO_MAX * factorViento

  const gastado = ambiente.costo + disposicion.costo + regla.costo
  const margen = Math.max(0, PRESUPUESTO - gastado)
  // La mitad de los días la cancha está limpia. Los estorbos tienen que ser la
  // excepción que hace memorable un día, no el estado normal del juego.
  const suerte = azar()
  const cantidadObstaculos =
    margen <= 0 ? 0 : suerte < 0.5 ? 0 : suerte < 0.85 ? 1 : Math.min(2, margen)

  const base: Cancha = {
    numero,
    mechas,
    viento,
    geometria,
    ambiente: ambiente.valor,
    disposicion: disposicion.valor,
    regla: regla.valor,
    obstaculos: [],
    tejos: regla.valor === 'un-tejo' ? 1 : TEJOS_POR_RONDA,
  }

  // Se agregan obstáculos solo si la cancha sigue teniendo respuesta.
  for (let intento = 0; intento < 6 && cantidadObstaculos > 0; intento++) {
    const candidata: Cancha = {
      ...base,
      obstaculos: obstaculosDe(azar, cantidadObstaculos, geometria),
    }
    if (tieneSolucion(candidata)) return candidata
  }

  return base
}

export function canchaDelDia(fecha = new Date()): Cancha {
  return generarCancha(semillaDelDia(fecha), numeroDeCancha(fecha))
}

/** Cancha de práctica: cambia en cada ronda, no gasta el reto del día. */
export function canchaLibre(): Cancha {
  return generarCancha(Math.floor(Math.random() * 2 ** 31), 0)
}
