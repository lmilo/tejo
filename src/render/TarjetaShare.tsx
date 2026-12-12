import {
  Circle,
  Group,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Skia,
  Text as SkiaText,
  vec,
  type SkFont,
} from '@shopify/react-native-skia'

import { RADIO_MECHA, RADIO_TEJO } from '@/game/constantes'
import { NOMBRE_REGLA, puntajeRonda, resolverMano } from '@/game/puntaje'
import type { Cancha, Jugada, Lanzamiento } from '@/game/tipos'
import { NOMBRE_AMBIENTE, PALETAS, c } from '@/theme/tokens'

/**
 * La tarjeta que se comparte. No es una captura del juego: es una pieza diseñada
 * para leerse en un chat, donde va a aparecer chica y entre otros mensajes.
 *
 * Muestra el cajón visto desde arriba —sin la perspectiva del juego— porque lo que
 * importa acá es dónde cayeron los tejos, y de frente eso se lee de un vistazo.
 * Como todo se dibuja con Skia, acá tampoco hay un solo emoji: los resultados son
 * discos de colores, no símbolos de sistema.
 */

export const ANCHO_TARJETA = 1080
export const ALTO_TARJETA = 1350

const MARGEN = 90
const CAJON = { x: 210, y: 470, lado: 660 }

const COLOR_JUGADA: Record<Jugada | 'arcilla', string> = {
  monona: '#FF9E3D',
  embocinada: c.luz,
  mecha: '#E8455A',
  mano: '#E8E2D6',
  arcilla: '#8A6142',
  nada: '#4A4640',
}

type Props = {
  cancha: Cancha
  lanzamientos: Lanzamiento[]
  fuenteTitulo: SkFont
  fuenteNumero: SkFont
  fuenteTexto: SkFont
  fuenteEtiqueta: SkFont
}

/** Del cajón (u de -ancho/2..ancho/2, v de 0..largo) al cuadrado de la tarjeta. */
function aTarjeta(u: number, v: number, cancha: Cancha) {
  const geo = cancha.geometria
  return {
    x: CAJON.x + ((u + geo.ancho / 2) / geo.ancho) * CAJON.lado,
    // v crece hacia el fondo del cajón; en la tarjeta, hacia arriba.
    y: CAJON.y + (1 - v / geo.largo) * CAJON.lado,
  }
}

function escalaCajon(cancha: Cancha) {
  return CAJON.lado / cancha.geometria.ancho
}

function centrado(font: SkFont, texto: string, centro: number) {
  return centro - font.measureText(texto).width / 2
}

export function TarjetaShare({
  cancha,
  lanzamientos,
  fuenteTitulo,
  fuenteNumero,
  fuenteTexto,
  fuenteEtiqueta,
}: Props) {
  const pal = PALETAS[cancha.ambiente]
  const geo = cancha.geometria
  const esc = escalaCajon(cancha)
  const puntos = puntajeRonda(lanzamientos)
  const mano = resolverMano(lanzamientos)
  const centro = ANCHO_TARJETA / 2

  const marco = Skia.PathBuilder.Make()
  marco.addRRect({
    rect: { x: CAJON.x - 26, y: CAJON.y - 26, width: CAJON.lado + 52, height: CAJON.lado + 52 },
    rx: 28,
    ry: 28,
  })

  const arcilla = Skia.PathBuilder.Make()
  arcilla.addRRect({
    rect: { x: CAJON.x, y: CAJON.y, width: CAJON.lado, height: CAJON.lado },
    rx: 10,
    ry: 10,
  })

  const bocin = aTarjeta(0, geo.largo / 2, cancha)
  const encabezado = cancha.numero > 0 ? `CANCHA #${cancha.numero}` : 'MODO LIBRE'
  const condiciones = [
    NOMBRE_AMBIENTE[cancha.ambiente],
    `${geo.distancia.toFixed(1).replace('.', ',')} m`,
  ]
  if (cancha.regla !== 'ninguna') condiciones.push(NOMBRE_REGLA[cancha.regla])
  const pie = condiciones.join('  ·  ')

  const etiquetaPuntos = puntos === 1 ? 'PUNTO' : 'PUNTOS'
  const anchoFicha = 46

  return (
    <Group>
      <Rect x={0} y={0} width={ANCHO_TARJETA} height={ALTO_TARJETA}>
        <LinearGradient
          start={vec(0, 0)}
          end={vec(0, ALTO_TARJETA)}
          colors={[pal.cieloAlto, pal.cieloMedio, pal.cieloBajo]}
          positions={[0, 0.55, 1]}
        />
      </Rect>

      <SkiaText x={MARGEN} y={175} text="TEJO" font={fuenteTitulo} color={c.texto} />
      <SkiaText x={MARGEN} y={228} text={encabezado} font={fuenteEtiqueta} color={pal.luz} />

      <SkiaText
        x={ANCHO_TARJETA - MARGEN - fuenteNumero.measureText(String(puntos)).width}
        y={215}
        text={String(puntos)}
        font={fuenteNumero}
        color={pal.luz}
      />
      <SkiaText
        x={ANCHO_TARJETA - MARGEN - fuenteEtiqueta.measureText(etiquetaPuntos).width}
        y={262}
        text={etiquetaPuntos}
        font={fuenteEtiqueta}
        color={c.textoTenue}
      />

      {/* El cajón visto de frente: lo que importa es dónde cayó cada tejo. */}
      <Path path={marco.build()} color={c.madera} />
      <Path path={arcilla.build()}>
        <RadialGradient
          c={vec(bocin.x, bocin.y)}
          r={CAJON.lado * 0.62}
          colors={[pal.arcillaHumeda, pal.arcilla, pal.arcillaClara]}
          positions={[0, 0.55, 1]}
        />
      </Path>

      {cancha.mechas.map((m, i) => {
        const p = aTarjeta(m.punto.u, m.punto.v, cancha)
        return (
          <Circle
            key={`m-${i}`}
            cx={p.x}
            cy={p.y}
            r={RADIO_MECHA * esc}
            color={m.detonada ? 'rgba(0,0,0,0.32)' : m.dorada ? c.luz : c.mechaPapel}
          />
        )
      })}

      <Circle cx={bocin.x} cy={bocin.y} r={geo.radioBocin * esc} color="rgba(0,0,0,0.55)" />
      <Circle
        cx={bocin.x}
        cy={bocin.y}
        r={geo.radioBocin * esc}
        style="stroke"
        strokeWidth={7}
        color={c.metal}
      />

      {lanzamientos.map((l, i) => {
        if (l.resultado.tipo !== 'cajon') return null
        const p = aTarjeta(l.resultado.punto.u, l.resultado.punto.v, cancha)
        return (
          <Group key={`t-${i}`}>
            <Circle cx={p.x} cy={p.y} r={RADIO_TEJO * esc * 1.25} color="rgba(0,0,0,0.35)" />
            <Circle cx={p.x} cy={p.y} r={RADIO_TEJO * esc} color={c.metal} />
            <Circle
              cx={p.x}
              cy={p.y}
              r={RADIO_TEJO * esc}
              style="stroke"
              strokeWidth={4}
              color={c.metalOscuro}
            />
          </Group>
        )
      })}

      {/* Una ficha por tejo, del color de la jugada. Reemplaza a los emojis del texto. */}
      {lanzamientos.map((l, i) => {
        const total = lanzamientos.length
        const paso = anchoFicha * 2 + 26
        const x = centro - ((total - 1) * paso) / 2 + i * paso
        const clave: Jugada | 'arcilla' =
          l.jugada !== 'nada'
            ? l.jugada
            : i === mano
              ? 'mano'
              : l.resultado.tipo === 'cajon'
                ? 'arcilla'
                : 'nada'
        return (
          <Group key={`f-${i}`}>
            <Circle cx={x} cy={1268} r={anchoFicha} color={COLOR_JUGADA[clave]} />
            <Circle
              cx={x}
              cy={1268}
              r={anchoFicha}
              style="stroke"
              strokeWidth={4}
              color="rgba(0,0,0,0.35)"
            />
          </Group>
        )
      })}

      <SkiaText
        x={centrado(fuenteTexto, pie, centro)}
        y={1180}
        text={pie}
        font={fuenteTexto}
        color={c.textoTenue}
      />
    </Group>
  )
}
