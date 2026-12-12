import { Circle, DashPathEffect, Group, Path, Skia } from '@shopify/react-native-skia'
import { useDerivedValue, type SharedValue } from 'react-native-reanimated'

import { proyectar, proyectarCajon } from '@/game/camara'
import {
  ARRASTRE_LATERAL_MAX,
  ARRASTRE_MAX,
  PASO_FIJO,
  TIEMPO_MAX_VUELO,
} from '@/game/constantes'
import type { Geometria } from '@/game/geometria'
import type { Obstaculo } from '@/game/tipos'
import { arrastreALanzamiento, avanzar, detectarImpacto, estadoInicial } from '@/game/fisica'
import { c } from '@/theme/tokens'

/**
 * La previsualización simula el mismo vuelo que va a ocurrir, con el mismo código:
 * lo punteado es exactamente lo que va a pasar. Si mintiera, el juego se sentiría
 * roto sin que el jugador sepa por qué.
 *
 * Se simula con paso grueso — alcanza para dibujar la curva y cuesta nada por frame.
 */

/**
 * Mismo paso que la simulación real. Con paso grueso el tejo avanza 45 cm entre
 * muestras y el cruce interpolado se corre unos centímetros: la marca caía al lado
 * de donde el tejo terminaba de verdad. Son ~220 iteraciones de aritmética simple
 * por frame, que en el hilo de UI no se notan.
 */
const PASO_PREVIO = PASO_FIJO
/** Derivado del corte de la simulación real, para que no se contradigan. */
const MAX_PASOS = Math.ceil(TIEMPO_MAX_VUELO / PASO_PREVIO)

function simularPrevio(
  dx: number,
  dy: number,
  viento: number,
  obstaculos: Obstaculo[],
  geo: Geometria,
) {
  'worklet'
  const { distancia, desvio } = arrastreALanzamiento(
    dx,
    dy,
    ARRASTRE_MAX,
    ARRASTRE_LATERAL_MAX,
    geo,
  )
  const e = estadoInicial(distancia, desvio, geo)
  const puntos: { x: number; y: number; z: number }[] = [{ ...e.pos }]
  // Un solo objeto reutilizado en vez de uno por paso: con ~220 pasos por frame y
  // 60 fps eso eran ~13.000 objetos por segundo de presión de GC sobre el hilo
  // que dibuja.
  const antes = { x: 0, y: 0, z: 0 }

  for (let i = 0; i < MAX_PASOS; i++) {
    antes.x = e.pos.x
    antes.y = e.pos.y
    antes.z = e.pos.z
    avanzar(e, viento, PASO_PREVIO)
    puntos.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z })
    const impacto = detectarImpacto(antes, e.pos, [], obstaculos, geo)
    if (impacto) return { puntos, impacto }
  }
  return { puntos, impacto: null }
}

type Props = {
  arrastreX: SharedValue<number>
  arrastreY: SharedValue<number>
  apuntando: SharedValue<boolean>
  viento: number
  alto: number
  geo: Geometria
  obstaculos: Obstaculo[]
  /** 0 oculta la trayectoria por completo; escala su longitud con la dificultad. */
  ayuda: number
  /**
   * Si se marca dónde va a aterrizar. Va aparte de `ayuda` a propósito: antes se
   * apagaba sola a partir de la quinta ronda por un contador guardado en disco, y
   * desde el juego no había forma de entender por qué había desaparecido.
   *
   * Es shared value y no booleano: un worklet captura las variables de JS al crearse,
   * así que un booleano suelto puede quedarse con el valor del primer render.
   */
  mostrarCaida: SharedValue<boolean>
}

export function Trayectoria({
  arrastreX,
  arrastreY,
  apuntando,
  viento,
  alto,
  geo,
  obstaculos,
  ayuda,
  mostrarCaida,
}: Props) {
  /**
   * El vuelo se simula UNA vez por frame y los tres dibujos leen de acá. Antes cada
   * uno lo simulaba por su cuenta: con el paso fino eso son 220 iteraciones por
   * dibujo, tres veces, en el hilo de UI y en cada frame del arrastre.
   */
  const vuelo = useDerivedValue(() =>
    simularPrevio(arrastreX.value, arrastreY.value, viento, obstaculos, geo),
  )

  const curva = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make()
    if (!apuntando.value || ayuda <= 0) return p.build()

    const { puntos } = vuelo.value
    // La ayuda recorta la punta: se ve por dónde sale, no dónde termina.
    const hasta = Math.max(2, Math.floor(puntos.length * ayuda))
    for (let i = 0; i < hasta; i++) {
      const q = proyectar(puntos[i], alto, geo)
      if (i === 0) p.moveTo(q.x, q.y)
      else p.lineTo(q.x, q.y)
    }
    return p.build()
  })

  /**
   * Dónde termina el tejo, sea donde sea.
   *
   * Antes esto se dibujaba a partir del tipo de impacto, y cada tipo iba por su lado:
   * un tiro corto se marcaba a los pies del jugador, uno que se iba largo o pegaba en
   * un palo no se marcaba, y uno fuera del cajón proyectaba un punto fuera de rango.
   * Moviendo el dedo la marca aparecía y desaparecía sin que se entendiera por qué.
   * El último punto de la trayectoria simulada es siempre el correcto.
   */
  /**
   * La misma trayectoria proyectada sobre el suelo. Es el truco que hace legible la
   * altura: con una sola curva en el aire no hay forma de saber si el tejo sube mucho
   * o si simplemente se aleja, porque las dos cosas lo mueven hacia arriba en pantalla.
   */
  const sombra = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make()
    if (!apuntando.value || ayuda <= 0) return p.build()

    const { puntos } = vuelo.value
    const hasta = Math.max(2, Math.floor(puntos.length * ayuda))
    for (let i = 0; i < hasta; i += 2) {
      const q = proyectar({ x: puntos[i].x, y: 0, z: puntos[i].z }, alto, geo)
      if (i === 0) p.moveTo(q.x, q.y)
      else p.lineTo(q.x, q.y)
    }
    return p.build()
  })

  const marca = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make()
    if (!mostrarCaida.value || !apuntando.value) return p.build()

    const { puntos, impacto } = vuelo.value
    if (!impacto || impacto.tipo === 'obstaculo') return p.build()

    // El punto que devuelve el impacto ya viene interpolado en el cruce; el último
    // punto del paso está siempre un poco pasado. Sobre el plano del cajón se usa el
    // primero, que además cae exactamente sobre la arcilla dibujada.
    //
    // 'largo' TIENE que entrar por acá: cruza el plano del cajón por encima del borde,
    // así que los dos últimos puntos están en el aire y la interpolación al suelo se
    // vuelve extrapolación — medido, la marca quedaba 441 px lejos del tejo, dibujada
    // debajo del cajón mientras el disco se iba por arriba.
    let q
    if (impacto.tipo === 'cajon' || impacto.tipo === 'fuera') {
      q = proyectarCajon(impacto.punto, alto, geo)
    } else if (impacto.tipo === 'largo' && impacto.punto) {
      q = proyectarCajon(impacto.punto, alto, geo)
    } else {
      const ultimo = puntos[puntos.length - 1]
      const previo = puntos[puntos.length - 2] ?? ultimo
      // Solo queda 'corto': acá sí la parábola cruza el suelo de verdad.
      const t = previo.y === ultimo.y ? 0 : previo.y / (previo.y - ultimo.y)
      q = proyectar(
        {
          x: previo.x + (ultimo.x - previo.x) * t,
          y: 0,
          z: previo.z + (ultimo.z - previo.z) * t,
        },
        alto,
        geo,
      )
    }

    const r = 0.13 * q.escala
    p.addOval({ x: q.x - r, y: q.y - r * 0.42, width: r * 2, height: r * 0.84 })
    return p.build()
  })

  /** Si el tiro se va contra un palo, se marca el choque: explica por qué no llega. */
  const choque = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make()
    if (!mostrarCaida.value || !apuntando.value) return p.build()

    const { puntos, impacto } = vuelo.value
    if (impacto?.tipo !== 'obstaculo') return p.build()

    const q = proyectar(puntos[puntos.length - 1], alto, geo)
    const r = 0.14 * q.escala
    p.moveTo(q.x - r, q.y - r)
    p.lineTo(q.x + r, q.y + r)
    p.moveTo(q.x + r, q.y - r)
    p.lineTo(q.x - r, q.y + r)
    return p.build()
  })



  return (
    <Group>
      <Path path={sombra} style="stroke" strokeWidth={4} color="rgba(0,0,0,0.35)" strokeCap="round">
        <DashPathEffect intervals={[7, 17]} />
      </Path>
      <Path path={curva} style="stroke" strokeWidth={5} color={c.textoTenue} strokeCap="round">
        <DashPathEffect intervals={[9, 15]} />
      </Path>
      <Path path={marca} style="stroke" strokeWidth={4} color={c.luz} />
      <Path path={choque} style="stroke" strokeWidth={7} strokeCap="round" color={c.mechaRoja} />
    </Group>
  )
}
