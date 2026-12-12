import { Blur, Circle, Group, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia'
import { useDerivedValue, type SharedValue } from 'react-native-reanimated'

import { proyectar } from '@/game/camara'
import { RADIO_TEJO } from '@/game/constantes'
import type { Geometria } from '@/game/geometria'
import { c, type PaletaTejo } from '@/theme/tokens'

/**
 * El tejo y su sombra.
 *
 * Lo que hace que un objeto en el aire se lea en tres dimensiones no es el objeto:
 * es la sombra en el suelo. Sin ella, el disco parece una calcomanía deslizándose
 * sobre el fondo, por más que la escala cambie con la distancia. La sombra da altura,
 * y la altura es lo único que la trayectoria no puede comunicar por sí sola.
 *
 * El disco se dibuja aplastado y con canto porque es un objeto plano visto desde
 * atrás y arriba: un círculo perfecto lo devuelve a las dos dimensiones.
 */

/** Qué tan aplastado se ve el disco en perspectiva. 1 sería un círculo de frente. */
const APLASTADO = 0.46
/** Espesor del tejo, en radios: lo que se ve de canto. */
const CANTO = 0.3

const reflejo = (() => {
  const p = Skia.PathBuilder.Make()
  p.moveTo(-0.62, -0.3)
  p.quadTo(0, -0.72, 0.62, -0.3)
  p.quadTo(0, -0.5, -0.62, -0.3)
  p.close()
  return p.build()
})()

type Props = {
  x: SharedValue<number>
  y: SharedValue<number>
  z: SharedValue<number>
  giro: SharedValue<number>
  visible: SharedValue<boolean>
  alto: number
  geo: Geometria
  /**
   * Franja de profundidad en la que este tejo se dibuja: `zMin < z <= zMax`.
   *
   * El orden del JSX ES el orden de dibujo, y por lo tanto la profundidad. Para que
   * el tejo pase por detrás de un poste hay que dibujarlo antes que él, y por delante
   * hay que dibujarlo después — pero eso cambia durante el vuelo. La solución es
   * poner varias copias intercaladas con los obstáculos y que cada una se muestre
   * solo en su franja. Ver TejoConOclusion.
   */
  zMax?: number
  zMin?: number
  /** Tejo equipado en la tienda. Solo cambia el color: la silueta es información. */
  paleta: PaletaTejo
}

export function Tejo({
  x,
  y,
  z,
  giro,
  visible,
  alto,
  geo,
  zMax = Infinity,
  zMin = -Infinity,
  paleta,
}: Props) {
  const enFranja = (zt: number) => {
    'worklet'
    return zt > zMin && zt <= zMax
  }
  const transform = useDerivedValue(() => {
    // La comparación va inline: una flecha declarada en el componente entra en el
    // closure del worklet y cambia en cada render, lo que reinicia el mapper.
    // Y se decide ANTES de proyectar: de las N+1 copias solo una se dibuja.
    if (!visible.value || z.value <= zMin || z.value > zMax) return [{ scale: 0 }]
    const p = proyectar({ x: x.value, y: y.value, z: z.value }, alto, geo)
    return [{ translateX: p.x }, { translateY: p.y }, { scale: p.escala * RADIO_TEJO }]
  })

  /** La sombra vive en el suelo, bajo el tejo: misma x y z, altura cero. */
  const sombra = useDerivedValue(() => {
    if (!visible.value || z.value <= zMin || z.value > zMax) return [{ scale: 0 }]
    const p = proyectar({ x: x.value, y: 0, z: z.value }, alto, geo)
    // Cuanto más alto va el tejo, más grande y más difusa se ve la sombra.
    const difusa = 1 + Math.max(0, y.value) * 0.07
    return [{ translateX: p.x }, { translateY: p.y }, { scale: p.escala * RADIO_TEJO * difusa }]
  })

  /** Y más tenue: a mayor altura, menos definida. Es lo que se lee como altura. */
  const opacidadSombra = useDerivedValue(() => {
    const altura = Math.max(0, y.value)
    return Math.max(0.06, 0.5 - altura * 0.055)
  })

  const giroTejo = useDerivedValue(() => [{ rotate: giro.value }])

  return (
    <Group>
      <Group transform={sombra} opacity={opacidadSombra}>
        <Group transform={[{ scaleY: 0.34 }]}>
          <Circle cx={0} cy={0} r={1.15} color="#000000">
            <Blur blur={0.35} />
          </Circle>
        </Group>
      </Group>

      <Group transform={transform}>
        <Group transform={[{ scaleY: APLASTADO }]}>
          {/* Canto: el espesor del disco, lo que lo separa de un círculo pintado. */}
          <Circle cx={0} cy={CANTO / APLASTADO} r={1} color={paleta.oscuro} />

          <Circle cx={0} cy={0} r={1}>
            <RadialGradient
              c={vec(-0.32, -0.34)}
              r={1.9}
              colors={[paleta.brillo, paleta.medio, paleta.oscuro]}
              positions={[0, 0.45, 1]}
            />
          </Circle>
          <Group transform={giroTejo}>
            <Path path={reflejo} color="rgba(255,255,255,0.45)" />
          </Group>
          <Circle cx={0} cy={0} r={1} style="stroke" strokeWidth={0.09} color={paleta.oscuro} />
        </Group>
      </Group>
    </Group>
  )
}
