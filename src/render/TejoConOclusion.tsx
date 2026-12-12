import { Fragment, useMemo } from 'react'
import type { SharedValue } from 'react-native-reanimated'

import type { Geometria } from '@/game/geometria'
import { franjasDeOclusion, obstaculosOrdenados } from '@/game/oclusion'
import type { Obstaculo } from '@/game/tipos'
import type { PaletaTejo } from '@/theme/tokens'

import { DibujoObstaculo } from './Obstaculos'
import { Tejo } from './Tejo'

/**
 * El tejo pasando por detrás de los postes.
 *
 * En Skia el orden del JSX es el orden de dibujo, y no hay z-buffer: lo último
 * dibujado tapa a lo anterior. Como la profundidad del tejo cambia en cada frame y
 * el árbol de componentes es estático, no se puede reordenar sobre la marcha.
 *
 * La salida es intercalar: se dibuja una copia del tejo antes de cada obstáculo y
 * una más al final, y cada copia solo aparece cuando el tejo está en su franja de
 * profundidad. Solo una está visible a la vez, así que el jugador ve un único tejo
 * que ahora sí desaparece detrás de los palos y reaparece del otro lado.
 *
 * Los obstáculos van ordenados de más lejano a más cercano, que es el orden en que
 * hay que pintarlos para que los de adelante tapen a los de atrás.
 */

type Props = {
  x: SharedValue<number>
  y: SharedValue<number>
  z: SharedValue<number>
  giro: SharedValue<number>
  visible: SharedValue<boolean>
  alto: number
  geo: Geometria
  obstaculos: Obstaculo[]
  paleta: PaletaTejo
}

export function TejoConOclusion({ obstaculos, ...tejo }: Props) {
  const { franjas, ordenados } = useMemo(
    () => ({
      franjas: franjasDeOclusion(obstaculos),
      ordenados: obstaculosOrdenados(obstaculos),
    }),
    [obstaculos],
  )

  return (
    <>
      {ordenados.map((o, i) => (
        <Fragment key={`capa-${i}`}>
          <Tejo {...tejo} zMax={franjas[i].zMax} zMin={franjas[i].zMin} />
          <DibujoObstaculo obstaculo={o} alto={tejo.alto} geo={tejo.geo} />
        </Fragment>
      ))}
      <Tejo
        {...tejo}
        zMax={franjas[franjas.length - 1].zMax}
        zMin={franjas[franjas.length - 1].zMin}
      />
    </>
  )
}
