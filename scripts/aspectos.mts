import { proyectar } from '../src/game/camara.ts'
import { GEOMETRIA_BASE } from '../src/game/geometria.ts'
import { simularVuelo } from '../src/game/fisica.ts'

console.log('formato   alto_logico   apex_min (16.5-20 m)')
for (const [nombre, alto] of [['4:3 tablet', 1333], ['16:9', 1778], ['19.5:9', 2167], ['20:9', 2222]] as const) {
  let peor = Infinity
  for (const distancia of [16.5, 18, 20]) {
    const geo = { ...GEOMETRIA_BASE, distancia }
    const { puntos } = simularVuelo(distancia, 0, 0, [], [], geo)
    peor = Math.min(peor, ...puntos.map((p) => proyectar(p, alto, geo).y))
  }
  console.log(`${nombre.padEnd(11)} ${String(alto).padStart(6)}      ${peor.toFixed(0).padStart(6)} ${peor > 0 ? '' : '  <-- SE SALE'}`)
}
