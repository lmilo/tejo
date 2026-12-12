import { Blur, Circle, Group, Path, Skia, type SkPath } from '@shopify/react-native-skia'
import { useCallback, useMemo } from 'react'
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'

import { ANCHO_LOGICO } from '@/game/constantes'
import { c, type PaletaExplosion } from '@/theme/tokens'

/**
 * La explosión es el gancho del juego: si esto no se siente brutal, el tejo no
 * tiene razón de existir. Se arma con seis capas que arrancan juntas y terminan
 * en momentos distintos, que es lo que hace que el golpe se lea como un evento
 * y no como una animación.
 *
 * Todos los números están acá arriba a propósito: se afinan mirando el teléfono,
 * no razonando.
 */

const DURACION = 1.0
const FLASH = 0.07
const ANILLO = 0.42
const CHISPAS = 28
const VIDA_CHISPA = 0.75
const VEL_MIN = 420
const VEL_MAX = 980
const GRAVEDAD_CHISPA = 1700
const ESTELA = 0.035
const SHAKE_AMPLITUD = 16
const SHAKE_DURACION = 0.24
const HUMO = 5

type Chispa = { vx: number; vy: number; tam: number; vida: number }

export type Explosion = {
  t: SharedValue<number>
  x: SharedValue<number>
  y: SharedValue<number>
  chispas: SharedValue<Chispa[]>
  detonar: (x: number, y: number) => void
}

export function useExplosion(): Explosion {
  const t = useSharedValue(DURACION)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const chispas = useSharedValue<Chispa[]>([])

  const detonar = useCallback(
    (px: number, py: number) => {
      x.value = px
      y.value = py

      const nuevas: Chispa[] = []
      for (let i = 0; i < CHISPAS; i++) {
        // Cono hacia arriba: las chispas salen de la arcilla, no en todas direcciones.
        const angulo = -Math.PI / 2 + (Math.random() - 0.5) * 2.5
        const vel = VEL_MIN + Math.random() * (VEL_MAX - VEL_MIN)
        nuevas.push({
          vx: Math.cos(angulo) * vel,
          vy: Math.sin(angulo) * vel,
          tam: 2.5 + Math.random() * 4.5,
          vida: VIDA_CHISPA * (0.55 + Math.random() * 0.45),
        })
      }
      chispas.value = nuevas

      t.value = 0
      t.value = withTiming(DURACION, { duration: DURACION * 1000, easing: Easing.linear })
    },
    [chispas, t, x, y],
  )

  // Objeto estable: si cambia por render, useShake reinicia su mapper y todo lo que
  // tenga la explosión en sus deps se recrea en cada render.
  return useMemo(() => ({ t, x, y, chispas, detonar }), [t, x, y, chispas, detonar])
}

/** Sacudida corta y seca. Larga se siente barata. */
export function useShake(explosion: Explosion) {
  return useDerivedValue(() => {
    const t = explosion.t.value
    if (t >= SHAKE_DURACION) return [{ translateX: 0 }, { translateY: 0 }]
    const caida = 1 - t / SHAKE_DURACION
    const fuerza = SHAKE_AMPLITUD * caida * caida
    return [
      { translateX: Math.sin(t * 190) * fuerza },
      { translateY: Math.cos(t * 145) * fuerza * 0.6 },
    ]
  })
}

export function Explosion({
  explosion,
  alto,
  paleta,
}: {
  explosion: Explosion
  alto: number
  /** Explosión equipada. El flash queda blanco: teñirlo le quita el golpe. */
  paleta: PaletaExplosion
}) {
  const { t, x, y, chispas } = explosion

  const opacidadFlash = useDerivedValue(() =>
    t.value >= FLASH ? 0 : 1 - t.value / FLASH,
  )

  const radioAnillo = useDerivedValue(() => {
    const p = Math.min(1, t.value / ANILLO)
    // Sale rápido y frena: la desaceleración es lo que lo hace ver como una onda.
    return 18 + (1 - (1 - p) * (1 - p)) * 210
  })

  const opacidadAnillo = useDerivedValue(() => {
    const p = t.value / ANILLO
    return p >= 1 ? 0 : (1 - p) * 0.9
  })

  /** Cada chispa es un segmento entre dónde estaba y dónde está: eso es la estela. */
  const trazoChispas = useDerivedValue<SkPath>(() => {
    const p = Skia.PathBuilder.Make()
    const tiempo = t.value
    const lista = chispas.value

    for (let i = 0; i < lista.length; i++) {
      const ch = lista[i]
      if (tiempo > ch.vida) continue
      const anterior = Math.max(0, tiempo - ESTELA)
      const px = x.value + ch.vx * tiempo
      const py = y.value + ch.vy * tiempo + 0.5 * GRAVEDAD_CHISPA * tiempo * tiempo
      const qx = x.value + ch.vx * anterior
      const qy = y.value + ch.vy * anterior + 0.5 * GRAVEDAD_CHISPA * anterior * anterior
      p.moveTo(qx, qy)
      p.lineTo(px, py)
    }
    return p.build()
  })

  const opacidadChispas = useDerivedValue(() => {
    const p = t.value / VIDA_CHISPA
    return p >= 1 ? 0 : 1 - p * p
  })

  /** El humo se queda después de todo lo demás: le da peso al golpe. */
  const opacidadHumo = useDerivedValue(() => {
    const p = t.value / DURACION
    if (p >= 1) return 0
    return Math.min(1, p * 4) * (1 - p) * 0.4
  })

  const humo = useDerivedValue(() => {
    const subida = t.value * 46
    return [{ translateX: x.value }, { translateY: y.value - subida }]
  })

  const escalaHumo = useDerivedValue(() => {
    const p = Math.min(1, t.value / DURACION)
    return [{ scale: 0.5 + p * 1.15 }]
  })

  return (
    <Group>
      <Group opacity={opacidadHumo} transform={humo}>
        <Group transform={escalaHumo}>
          {Array.from({ length: HUMO }).map((_, i) => {
            const angulo = (i / HUMO) * Math.PI * 2
            return (
              <Circle
                key={i}
                cx={Math.cos(angulo) * 34}
                cy={Math.sin(angulo) * 18}
                r={40}
                color={c.metalOscuro}
              />
            )
          })}
          <Blur blur={16} />
        </Group>
      </Group>

      <Group opacity={opacidadAnillo}>
        <Circle cx={x} cy={y} r={radioAnillo} style="stroke" strokeWidth={7} color={paleta.anillo} />
      </Group>

      <Group opacity={opacidadChispas}>
        <Path
          path={trazoChispas}
          style="stroke"
          strokeWidth={4.5}
          strokeCap="round"
          color={paleta.chispa}
        />
        <Path
          path={trazoChispas}
          style="stroke"
          strokeWidth={11}
          strokeCap="round"
          color={paleta.halo}
        >
          <Blur blur={5} />
        </Path>
      </Group>

      {/* El flash va último para que tape todo lo demás durante sus dos frames. */}
      <Group opacity={opacidadFlash}>
        <Circle cx={ANCHO_LOGICO / 2} cy={alto / 2} r={alto} color={c.flash} />
      </Group>
    </Group>
  )
}
