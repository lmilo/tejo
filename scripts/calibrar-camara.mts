/**
 * Herramienta de calibración del encuadre. Busca, para cada distancia de cancha, el
 * FACTOR_ALTURA_BASE que deja el punto más alto del arco a `APEX_OBJETIVO` píxeles
 * del borde superior, y ajusta una recta a esos valores.
 *
 * No es un test: es la herramienta con la que se obtuvieron las constantes de camara.ts.
 *   npx tsx --conditions=import scripts/calibrar-camara.mts
 */
import { ANCHO_LOGICO } from '../src/game/constantes.ts'
import { GEOMETRIA_BASE, bordeCajon, type Geometria } from '../src/game/geometria.ts'
import { simularVuelo } from '../src/game/fisica.ts'

const ALTO = 1778
const APEX_OBJETIVO = 135
const K = 12
const ESCALA_REFERENCIA = 300
const DISTANCIA_REFERENCIA = 18
const Y_LANZAMIENTO = 0.88
const Y_CAJON = 0.34
const EXP = 10

function apexCon(base: number, geo: Geometria): number {
  const { puntos } = simularVuelo(geo.distancia, 0, 0, [], [], geo)
  let minimo = Infinity
  for (const p of puntos) {
    const t = Math.min(1.15, Math.max(0, p.z / (p.z + K) / (geo.distancia / (geo.distancia + K))))
    const enCajon = (ESCALA_REFERENCIA * DISTANCIA_REFERENCIA) / geo.distancia
    const escala = (enCajon * (geo.distancia + K)) / (p.z + K)
    const suelo = ALTO * (Y_LANZAMIENTO + (Y_CAJON - Y_LANZAMIENTO) * t)
    const factor = base + (1 - base) * Math.pow(t, EXP)
    minimo = Math.min(minimo, suelo - p.y * escala * factor)
  }
  return minimo
}

const muestras: { d: number; base: number }[] = []
for (const distancia of [16.5, 17, 18, 19, 20]) {
  const geo = { ...GEOMETRIA_BASE, distancia }
  let lo = 0.05
  let hi = 0.4
  for (let i = 0; i < 40; i++) {
    const medio = (lo + hi) / 2
    if (apexCon(medio, geo) < APEX_OBJETIVO) hi = medio
    else lo = medio
  }
  const base = (lo + hi) / 2
  muestras.push({ d: distancia, base })
  console.log(`distancia ${distancia}  ->  base ${base.toFixed(4)}  (apex ${apexCon(base, geo).toFixed(0)})`)
}

// Ajuste por mínimos cuadrados: base = m·distancia + b
const n = muestras.length
const sx = muestras.reduce((s, m) => s + m.d, 0)
const sy = muestras.reduce((s, m) => s + m.base, 0)
const sxy = muestras.reduce((s, m) => s + m.d * m.base, 0)
const sxx = muestras.reduce((s, m) => s + m.d * m.d, 0)
const m = (n * sxy - sx * sy) / (n * sxx - sx * sx)
const b = (sy - m * sx) / n

console.log(`\nbase(distancia) = ${m.toFixed(6)} * distancia + ${b.toFixed(6)}`)
let peor = 0
for (const s of muestras) {
  const geo = { ...GEOMETRIA_BASE, distancia: s.d }
  const apex = apexCon(m * s.d + b, geo)
  peor = Math.max(peor, Math.abs(apex - APEX_OBJETIVO))
  console.log(`  ${s.d} m -> apex ${apex.toFixed(0)}`)
}
console.log(`\ndesvío máximo del objetivo: ${peor.toFixed(0)} px  (ancho lógico ${ANCHO_LOGICO}, alto ${ALTO})`)
console.log(`borde del cajón a 18 m: ${bordeCajon(GEOMETRIA_BASE).toFixed(2)} m\n`)
