import {
  ALTURA_LANZAMIENTO,
  DESVIO_LATERAL_MAX,
  DISTANCIA_MAX,
  DISTANCIA_MIN,
  ELEVACION,
  GRAVEDAD,
  PASO_FIJO,
  RADIO_MECHA,
  RADIO_TEJO,
  TIEMPO_MAX_VUELO,
} from './constantes'
import { bordeCajon, type Geometria } from './geometria'
import type {
  EstadoTejo,
  Mecha,
  Obstaculo,
  PuntoCajon,
  ResultadoImpacto,
  Vec3,
} from './tipos'

/**
 * Ojo con el orden en este archivo: el plugin de worklets convierte las declaraciones
 * de función en asignaciones, así que se pierde el hoisting. Un worklet que llame a
 * otro declarado más abajo lo captura como undefined y revienta solo en el dispositivo
 * — en Node los tests pasan igual. Las dependencias van siempre declaradas antes.
 * `npm run verificar` incluye un chequeo estático de esto.
 */

/** Un punto de la superficie del cajón en coordenadas de mundo. */
export function puntoCajonAMundo(p: PuntoCajon, geo: Geometria): Vec3 {
  'worklet'
  return {
    x: p.u,
    y: p.v * Math.sin(geo.inclinacion),
    z: bordeCajon(geo) + p.v * Math.cos(geo.inclinacion),
  }
}

/**
 * Distancia con signo al plano del cajón: positiva mientras el tejo va por delante
 * y por encima, negativa una vez lo atravesó. El cruce por cero es el impacto.
 */
function distanciaAlPlano(p: Vec3, geo: Geometria): number {
  'worklet'
  return (
    p.y * Math.cos(geo.inclinacion) - (p.z - bordeCajon(geo)) * Math.sin(geo.inclinacion)
  )
}

/** Altura del terreno a esa profundidad: 0 en la tierra, la pendiente sobre el cajón. */
export function alturaSuperficie(z: number, geo: Geometria): number {
  'worklet'
  const borde = bordeCajon(geo)
  if (z <= borde) return 0
  const v = (z - borde) / Math.cos(geo.inclinacion)
  return (v > geo.largo ? geo.largo : v) * Math.sin(geo.inclinacion)
}

/** Velocidad inicial que hace caer el tejo a `distancia`, desviado `desvio` metros. */
export function velocidadInicial(distancia: number, desvio: number, geo: Geometria): Vec3 {
  'worklet'
  const cosE = Math.cos(ELEVACION)
  const tanE = Math.tan(ELEVACION)
  // Despejado de y(t) = alturaSuperficie con z(t) = distancia. Apuntar al suelo plano
  // dejaría el tejo corto: sobre el cajón la superficie está casi medio metro más arriba.
  const caida = ALTURA_LANZAMIENTO + distancia * tanE - alturaSuperficie(distancia, geo)
  const potencia = distancia * Math.sqrt(GRAVEDAD / (2 * cosE * cosE * caida))
  const vz = potencia * cosE
  return { x: (desvio * vz) / distancia, y: potencia * Math.sin(ELEVACION), z: vz }
}

/**
 * Convierte un arrastre en el lanzamiento que representa.
 * El rango de distancia se centra en el cajón del día: si la cancha se acerca o se
 * aleja, el recorrido del dedo sigue cubriéndola con el mismo margen a cada lado.
 */
export function arrastreALanzamiento(
  dx: number,
  dy: number,
  maxLargo: number,
  maxLateral: number,
  geo: Geometria,
) {
  'worklet'
  const largo = Math.max(0, Math.min(1, dy / maxLargo))
  const lateral = Math.max(-1, Math.min(1, -dx / maxLateral))
  const centro = geo.distancia
  const min = centro - (DISTANCIA_MAX - DISTANCIA_MIN) / 2
  const max = centro + (DISTANCIA_MAX - DISTANCIA_MIN) / 2
  return {
    distancia: min + largo * (max - min),
    desvio: lateral * DESVIO_LATERAL_MAX,
    tension: largo,
  }
}

export function estadoInicial(distancia: number, desvio: number, geo: Geometria): EstadoTejo {
  'worklet'
  return {
    pos: { x: 0, y: ALTURA_LANZAMIENTO, z: 0 },
    vel: velocidadInicial(distancia, desvio, geo),
    giro: 0,
  }
}

/**
 * Un paso de integración. Muta el estado: en el hilo de UI no se asignan objetos por frame.
 * Incluye el término 1/2·a·dt² porque con aceleración constante eso lo vuelve exacto —
 * con Euler simple el tejo caía unos centímetros corto y la previsualización mentía.
 */
export function avanzar(e: EstadoTejo, viento: number, dt: number): void {
  'worklet'
  const medioDt2 = 0.5 * dt * dt
  e.pos.x += e.vel.x * dt + viento * medioDt2
  e.pos.y += e.vel.y * dt - GRAVEDAD * medioDt2
  e.pos.z += e.vel.z * dt
  e.vel.x += viento * dt
  e.vel.y -= GRAVEDAD * dt
  e.giro += 9 * dt
}

/**
 * Choque contra un obstáculo del camino. Devuelve el índice del que pegó, o -1.
 *
 * Se evalúa en el cruce del plano z de cada obstáculo, interpolando: a 120 pasos por
 * segundo el tejo avanza ~11 cm por paso y un poste de 30 cm se colaría entre dos
 * muestras si se comparara solo posición contra posición.
 */
export function golpeaObstaculo(antes: Vec3, despues: Vec3, obstaculos: Obstaculo[]): number {
  'worklet'
  for (let i = 0; i < obstaculos.length; i++) {
    const o = obstaculos[i]
    if (antes.z > o.z || despues.z <= o.z) continue

    const t = (o.z - antes.z) / (despues.z - antes.z)
    const x = antes.x + (despues.x - antes.x) * t
    const y = antes.y + (despues.y - antes.y) * t

    if (o.tipo === 'poste') {
      if (Math.abs(x - o.u) < o.ancho / 2 + RADIO_TEJO && y < o.alto) return i
    } else {
      // Travesaño: se puede pasar por encima o por debajo, no a través.
      if (Math.abs(y - o.altura) < o.grosor / 2 + RADIO_TEJO) return i
    }
  }
  return -1
}

/** Punto de la superficie del cajón donde cayó, o null si el tejo aún vuela. */
function resolverCruce(antes: Vec3, despues: Vec3, geo: Geometria): PuntoCajon | null {
  'worklet'
  const fa = distanciaAlPlano(antes, geo)
  const fd = distanciaAlPlano(despues, geo)
  if (fa <= 0 || fd > 0) return null
  const t = fa / (fa - fd)
  const x = antes.x + (despues.x - antes.x) * t
  const y = antes.y + (despues.y - antes.y) * t
  return { u: x, v: y / Math.sin(geo.inclinacion) }
}

export function clasificarImpacto(
  punto: PuntoCajon,
  mechas: Mecha[],
  geo: Geometria,
): ResultadoImpacto {
  'worklet'
  if (punto.v > geo.largo) return { tipo: 'largo', punto }
  if (punto.v < 0 || Math.abs(punto.u) > geo.ancho / 2) return { tipo: 'fuera', punto }

  const centro = { u: 0, v: geo.largo / 2 }
  const du = punto.u - centro.u
  const dv = punto.v - centro.v
  const distanciaCentro = Math.sqrt(du * du + dv * dv)

  const detonadas: number[] = []
  const alcance = RADIO_TEJO + RADIO_MECHA
  for (let i = 0; i < mechas.length; i++) {
    if (mechas[i].detonada) continue
    const mu = punto.u - mechas[i].punto.u
    const mv = punto.v - mechas[i].punto.v
    if (Math.sqrt(mu * mu + mv * mv) < alcance) detonadas.push(i)
  }

  return {
    tipo: 'cajon',
    punto,
    enBocin: distanciaCentro < geo.radioBocin,
    mechasDetonadas: detonadas,
  }
}

/**
 * Resuelve un paso del vuelo: null mientras el tejo siga en el aire.
 * La usa el loop del hilo de UI, que no puede simular todo de una.
 */
export function detectarImpacto(
  antes: Vec3,
  despues: Vec3,
  mechas: Mecha[],
  obstaculos: Obstaculo[],
  geo: Geometria,
): ResultadoImpacto | null {
  'worklet'
  const golpe = golpeaObstaculo(antes, despues, obstaculos)
  if (golpe >= 0) return { tipo: 'obstaculo', indice: golpe, punto: despues }

  const cruce = resolverCruce(antes, despues, geo)
  if (cruce) return clasificarImpacto(cruce, mechas, geo)
  if (despues.y <= 0) {
    return { tipo: 'corto', distanciaFaltante: bordeCajon(geo) - despues.z }
  }
  return null
}

/**
 * Simula el vuelo completo y devuelve la trayectoria proyectable y el impacto.
 * La usan tanto la previsualización del apuntado como la jugada real, así que
 * lo que se ve punteado es exactamente lo que va a pasar.
 */
export function simularVuelo(
  distancia: number,
  desvio: number,
  viento: number,
  mechas: Mecha[],
  obstaculos: Obstaculo[],
  geo: Geometria,
): { puntos: Vec3[]; resultado: ResultadoImpacto; tiempoVuelo: number } {
  'worklet'
  const e = estadoInicial(distancia, desvio, geo)
  const puntos: Vec3[] = [{ x: e.pos.x, y: e.pos.y, z: e.pos.z }]
  let t = 0

  while (t < TIEMPO_MAX_VUELO) {
    const antes = { x: e.pos.x, y: e.pos.y, z: e.pos.z }
    avanzar(e, viento, PASO_FIJO)
    t += PASO_FIJO
    puntos.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z })

    const impacto = detectarImpacto(antes, e.pos, mechas, obstaculos, geo)
    if (impacto) return { puntos, resultado: impacto, tiempoVuelo: t }
  }

  return { puntos, resultado: { tipo: 'largo' }, tiempoVuelo: t }
}

/** Distancia al centro del bocín; decide la mano al cerrar la ronda. */
export function distanciaAlBocin(resultado: ResultadoImpacto, geo: Geometria): number {
  'worklet'
  if (resultado.tipo === 'corto') return 100 + resultado.distanciaFaltante
  if (resultado.tipo === 'obstaculo') return 100
  if (resultado.tipo === 'largo') {
    if (!resultado.punto) return 100
    const du = resultado.punto.u
    const dv = resultado.punto.v - geo.largo / 2
    return 100 + Math.sqrt(du * du + dv * dv)
  }
  const du = resultado.punto.u
  const dv = resultado.punto.v - geo.largo / 2
  return Math.sqrt(du * du + dv * dv)
}
