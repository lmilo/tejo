import { Blur, Group, Path, Skia } from '@shopify/react-native-skia'
import { useMemo } from 'react'

import { proyectar } from '@/game/camara'
import type { Geometria } from '@/game/geometria'
import type { Obstaculo } from '@/game/tipos'
import { c } from '@/theme/tokens'

/**
 * Los obstáculos son información de juego, no decorado: si se confunden con el fondo,
 * el jugador pierde por algo que no vio y siente que el juego le hizo trampa.
 *
 * Por eso no se pintan de un color y ya: van con franjas alternadas de alto contraste,
 * como un poste de obra. La silueta se lee sobre cualquiera de los cinco ambientes,
 * incluso sobre la niebla clara, donde un marrón oscuro desaparecería.
 *
 * Viven fuera del escenario para poder intercalarlos con el tejo y que la oclusión
 * funcione: el orden en que se dibujan ES la profundidad.
 */

function formas(o: Obstaculo, alto: number, geo: Geometria) {
  const contorno = Skia.PathBuilder.Make()
  const franjas: ReturnType<typeof contorno.build>[] = []

  if (o.tipo === 'poste') {
    const base = proyectar({ x: o.u, y: 0, z: o.z }, alto, geo)
    const cima = proyectar({ x: o.u, y: o.alto, z: o.z }, alto, geo)
    const medio = o.ancho * base.escala * 0.5

    contorno.moveTo(base.x - medio, base.y)
    contorno.lineTo(cima.x - medio * 0.72, cima.y)
    contorno.lineTo(cima.x + medio * 0.72, cima.y)
    contorno.lineTo(base.x + medio, base.y)
    contorno.close()

    // Bandas horizontales: se cuentan de un vistazo y dan sensación de altura.
    const bandas = 5
    for (let i = 0; i < bandas; i += 2) {
      const t0 = i / bandas
      const t1 = Math.min(1, (i + 1) / bandas)
      const y0 = base.y + (cima.y - base.y) * t0
      const y1 = base.y + (cima.y - base.y) * t1
      const w0 = medio * (1 - 0.28 * t0)
      const w1 = medio * (1 - 0.28 * t1)
      const f = Skia.PathBuilder.Make()
      f.moveTo(base.x - w0, y0)
      f.lineTo(base.x - w1, y1)
      f.lineTo(base.x + w1, y1)
      f.lineTo(base.x + w0, y0)
      f.close()
      franjas.push(f.build())
    }
    return { contorno: contorno.build(), franjas }
  }

  const izq = proyectar({ x: -3.2, y: o.altura, z: o.z }, alto, geo)
  const der = proyectar({ x: 3.2, y: o.altura, z: o.z }, alto, geo)
  const grosor = Math.max(7, o.grosor * izq.escala)

  contorno.moveTo(izq.x, izq.y - grosor / 2)
  contorno.lineTo(der.x, der.y - grosor / 2)
  contorno.lineTo(der.x, der.y + grosor / 2)
  contorno.lineTo(izq.x, izq.y + grosor / 2)
  contorno.close()

  const bandas = 12
  for (let i = 0; i < bandas; i += 2) {
    const x0 = izq.x + ((der.x - izq.x) * i) / bandas
    const x1 = izq.x + ((der.x - izq.x) * (i + 1)) / bandas
    const y0 = izq.y + ((der.y - izq.y) * i) / bandas
    const y1 = izq.y + ((der.y - izq.y) * (i + 1)) / bandas
    const f = Skia.PathBuilder.Make()
    f.moveTo(x0, y0 - grosor / 2)
    f.lineTo(x1, y1 - grosor / 2)
    f.lineTo(x1, y1 + grosor / 2)
    f.lineTo(x0, y0 + grosor / 2)
    f.close()
    franjas.push(f.build())
  }
  return { contorno: contorno.build(), franjas }
}

export function DibujoObstaculo({
  obstaculo,
  alto,
  geo,
}: {
  obstaculo: Obstaculo
  alto: number
  geo: Geometria
}) {
  const { contorno, franjas } = useMemo(() => formas(obstaculo, alto, geo), [obstaculo, alto, geo])

  return (
    <Group>
      {/* Halo oscuro: despega la silueta de los fondos claros como la niebla. */}
      <Path path={contorno} style="stroke" strokeWidth={11} color="rgba(0,0,0,0.55)">
        <Blur blur={5} />
      </Path>
      <Path path={contorno} color={c.obstaculoClaro} />
      {franjas.map((f, j) => (
        <Path key={j} path={f} color={c.obstaculoOscuro} />
      ))}
      <Path path={contorno} style="stroke" strokeWidth={3} color={c.obstaculoBorde} />
    </Group>
  )
}
