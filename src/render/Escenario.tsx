import {
  Blur,
  Circle,
  Group,
  LinearGradient,
  Path,
  RadialGradient,
  Skia,
  vec,
} from '@shopify/react-native-skia'
import { useMemo } from 'react'

import { compresionPendiente, escalaEn, proyectar, proyectarCajon, sueloEn } from '@/game/camara'
import { ANCHO_LOGICO, RADIO_MECHA, RADIO_TEJO } from '@/game/constantes'
import { bordeCajon } from '@/game/geometria'
import type { Cancha, PuntoCajon } from '@/game/tipos'
import { CANCHAS, PALETAS, c, type Paleta } from '@/theme/tokens'

/**
 * Todo el decorado. No cambia dentro de una ronda, así que se arma una sola vez en JS
 * y el hilo de UI solo dibuja: lo único que se recalcula por frame es el tejo, la
 * trayectoria y las explosiones.
 */

function pathCajon(cancha: Cancha, alto: number, margen = 0) {
  const geo = cancha.geometria
  const esquinas: PuntoCajon[] = [
    { u: -geo.ancho / 2 - margen, v: -margen },
    { u: geo.ancho / 2 + margen, v: -margen },
    { u: geo.ancho / 2 + margen, v: geo.largo + margen },
    { u: -geo.ancho / 2 - margen, v: geo.largo + margen },
  ]
  const p = Skia.PathBuilder.Make()
  esquinas.forEach((e, i) => {
    const { x, y } = proyectarCajon(e, alto, geo)
    if (i === 0) p.moveTo(x, y)
    else p.lineTo(x, y)
  })
  p.close()
  return p.build()
}

/** La tierra alrededor del cajón: un trapecio que se angosta hacia el fondo. */
function pathSuelo(cancha: Cancha, alto: number) {
  const geo = cancha.geometria
  const p = Skia.PathBuilder.Make()
  const cerca = sueloEn(0, alto, geo)
  const lejos = sueloEn(geo.distancia + 3, alto, geo)
  const escCerca = escalaEn(0, geo)
  const escLejos = escalaEn(geo.distancia + 3, geo)
  const cx = ANCHO_LOGICO / 2
  p.moveTo(cx - 6 * escCerca, cerca + alto)
  p.lineTo(cx - 4 * escLejos, lejos)
  p.lineTo(cx + 4 * escLejos, lejos)
  p.lineTo(cx + 6 * escCerca, cerca + alto)
  p.close()
  return p.build()
}

/** Elipse sobre la arcilla: un círculo en la pendiente se ve aplastado. */
function pathEnPendiente(punto: PuntoCajon, radio: number, cancha: Cancha, alto: number) {
  const geo = cancha.geometria
  const { x, y, escala } = proyectarCajon(punto, alto, geo)
  const rx = radio * escala
  const ry = rx * compresionPendiente(punto.v, radio, alto, geo)
  const p = Skia.PathBuilder.Make()
  p.addOval({ x: x - rx, y: y - ry, width: rx * 2, height: ry * 2 })
  return p.build()
}

/** Mecha: triángulo de papel doblado, en dos tonos para que se lea como plegado. */
function pathsMecha(punto: PuntoCajon, cancha: Cancha, alto: number) {
  const geo = cancha.geometria
  const { x, y, escala } = proyectarCajon(punto, alto, geo)
  const r = RADIO_MECHA * escala
  const h = r * 2 * compresionPendiente(punto.v, RADIO_MECHA, alto, geo)

  const claro = Skia.PathBuilder.Make()
  claro.moveTo(x, y - h)
  claro.lineTo(x - r, y + h * 0.35)
  claro.lineTo(x, y + h * 0.15)
  claro.close()

  const oscuro = Skia.PathBuilder.Make()
  oscuro.moveTo(x, y - h)
  oscuro.lineTo(x + r, y + h * 0.35)
  oscuro.lineTo(x, y + h * 0.15)
  oscuro.close()

  return { claro: claro.build(), oscuro: oscuro.build() }
}

function rectCompleto(alto: number) {
  const p = Skia.PathBuilder.Make()
  p.addRect({ x: 0, y: 0, width: ANCHO_LOGICO, height: alto })
  return p.build()
}

type Props = { alto: number; cancha: Cancha; impactos: PuntoCajon[] }

/**
 * Las marcas de los tejos ya lanzados son parte del juego, no decoración: con la
 * previsualización recortada, son la única forma que tiene el jugador de saber por
 * dónde anduvo y corregir. Quitar la ayuda sin devolver esta información no hace
 * el juego más difícil, lo hace injusto.
 */
export function Escenario({ alto, cancha, impactos }: Props) {
  const geo = cancha.geometria
  // El decorado comprado manda sobre el ambiente sorteado, pero solo en lo visual.
  const pal: Paleta =
    (cancha.decorado && CANCHAS[cancha.decorado as keyof typeof CANCHAS]) ||
    PALETAS[cancha.ambiente]

  const formas = useMemo(() => {
    const centro = { u: 0, v: geo.largo / 2 }
    return {
      fondo: rectCompleto(alto),
      suelo: pathSuelo(cancha, alto),
      marco: pathCajon(cancha, alto, 0.09),
      arcilla: pathCajon(cancha, alto, 0),
      bocinExterior: pathEnPendiente(centro, geo.radioBocin * 1.18, cancha, alto),
      bocin: pathEnPendiente(centro, geo.radioBocin, cancha, alto),
      centroProyectado: proyectarCajon(centro, alto, geo),
      mechas: cancha.mechas.map((m) => ({
        detonada: m.detonada,
        dorada: m.dorada,
        ...pathsMecha(m.punto, cancha, alto),
      })),
      marcas: impactos.map((p) => ({
        hoyo: pathEnPendiente(p, RADIO_TEJO * 1.05, cancha, alto),
        borde: pathEnPendiente(p, RADIO_TEJO * 1.35, cancha, alto),
      })),
    }
  }, [alto, cancha, geo, impactos])

  const horizonte = sueloEn(geo.distancia, alto, geo)

  return (
    <Group>
      <Path path={formas.fondo}>
        <LinearGradient
          start={vec(0, 0)}
          end={vec(0, alto)}
          colors={[pal.cieloAlto, pal.cieloMedio, pal.cieloBajo]}
          positions={[0, 0.45, 1]}
        />
      </Path>

      {/* Luz de la cancha: el halo cae sobre el cajón y define dónde mirar. */}
      <Circle cx={ANCHO_LOGICO / 2} cy={horizonte} r={ANCHO_LOGICO * 0.72}>
        <RadialGradient
          c={vec(ANCHO_LOGICO / 2, horizonte)}
          r={ANCHO_LOGICO * 0.72}
          colors={[pal.luzHalo, 'rgba(0,0,0,0)']}
        />
      </Circle>

      <Path path={formas.suelo}>
        <LinearGradient
          start={vec(0, horizonte)}
          end={vec(0, alto)}
          colors={[c.madera, pal.cieloAlto]}
        />
      </Path>

      <Path path={formas.marco} color={c.madera} />
      <Path path={formas.marco} style="stroke" strokeWidth={3} color={c.maderaClara} />

      <Path path={formas.arcilla}>
        <RadialGradient
          c={vec(formas.centroProyectado.x, formas.centroProyectado.y)}
          r={geo.ancho * formas.centroProyectado.escala * 0.75}
          colors={[pal.arcillaHumeda, pal.arcilla, pal.arcillaClara]}
          positions={[0, 0.55, 1]}
        />
      </Path>

      {formas.marcas.map((m, i) => (
        <Group key={`marca-${i}`}>
          <Path path={m.borde} color={pal.arcillaClara} opacity={0.55} />
          <Path path={m.hoyo} color={pal.arcillaHumeda} />
          <Path path={m.hoyo} style="stroke" strokeWidth={2} color={c.nocheProfunda} opacity={0.5} />
        </Group>
      ))}

      <Path path={formas.bocinExterior} color={c.metalOscuro} />
      <Path path={formas.bocin}>
        <LinearGradient
          start={vec(formas.centroProyectado.x, formas.centroProyectado.y - 30)}
          end={vec(formas.centroProyectado.x, formas.centroProyectado.y + 30)}
          colors={[c.nocheProfunda, pal.arcillaHumeda]}
        />
      </Path>
      <Path path={formas.bocin} style="stroke" strokeWidth={4} color={c.metal} />

      {formas.mechas.map((m, i) =>
        m.detonada ? null : (
          <Group key={`mecha-${i}`}>
            <Path path={m.claro} color={m.dorada ? c.luz : c.mechaPapel} />
            <Path path={m.oscuro} color={m.dorada ? c.oro : c.mechaSombra} />
          </Group>
        ),
      )}


      {/* Velo atmosférico: la niebla se come el fondo, la noche no lo toca. */}
      {pal.velado > 0 ? (
        <Group opacity={pal.velado}>
          <Path path={formas.fondo} color={pal.velo}>
            <Blur blur={2} />
          </Path>
        </Group>
      ) : null}
    </Group>
  )
}
