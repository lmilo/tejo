/**
 * Genera los iconos de la app.
 *
 *   npm run iconos
 *
 * El emblema es el bocín con una mecha prendida: un anillo es de las siluetas más
 * reconocibles que hay a 48 px, y la mecha es lo único que identifica al tejo y no a
 * cualquier juego de puntería. Todo el detalle interior es decoración — si el anillo
 * y el triángulo no se distinguen en negro sobre blanco, el icono no sirve.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  anillo,
  aPng,
  degradadoVertical,
  disco,
  halo,
  hex,
  lienzo,
  poligono,
  rellenar,
  type Color,
  type Lienzo,
} from './lib-png.mts'

const SALIDA = 'assets/images'

const NOCHE_ALTA = hex('#0B1420')
const NOCHE_BAJA = hex('#16283F')
const LUZ = hex('#FFD166')
const METAL = hex('#B9C3CC')
const METAL_OSCURO = hex('#5E6A75')
const METAL_BRILLO = hex('#EEF3F7')
const HUECO = hex('#070D14')
const PAPEL = hex('#F2E4C9')
const PAPEL_SOMBRA = hex('#C9B694')
const ROJA = hex('#E8455A')
const BLANCO = hex('#FFFFFF')

/**
 * El bocín con sus cuatro mechas y una estallando: es la cancha vista desde arriba,
 * el objeto que identifica al tejo y no a cualquier juego de puntería.
 *
 * La primera versión era el anillo solo con una mecha al costado, y fallaba por dos
 * razones: el hueco negro se comía el 70% del icono, y el triángulo suelto se leía
 * como un cucurucho. Con las cuatro mechas la silueta se llena y se vuelve distintiva,
 * y el estallido pone el acento donde está el gancho del juego.
 */
function emblema(l: Lienzo, cx: number, cy: number, r: number, mono = false) {
  const solido: Color = BLANCO
  const rBocin = r * 0.52
  const rMechas = r * 0.72

  // Mechas primero: el anillo se dibuja encima y las apoya sobre su borde.
  for (let i = 0; i < 4; i++) {
    const ang = -Math.PI / 4 + (i * Math.PI) / 2
    const estalla = i === 0
    const mx = cx + Math.cos(ang) * rMechas
    const my = cy + Math.sin(ang) * rMechas
    const m = r * 0.3

    if (estalla && !mono) continue

    const cima: [number, number] = [mx + Math.cos(ang) * m, my + Math.sin(ang) * m]
    const izq: [number, number] = [
      mx + Math.cos(ang + 2.3) * m * 0.85,
      my + Math.sin(ang + 2.3) * m * 0.85,
    ]
    const der: [number, number] = [
      mx + Math.cos(ang - 2.3) * m * 0.85,
      my + Math.sin(ang - 2.3) * m * 0.85,
    ]
    poligono(l, [cima, izq, der], mono ? solido : PAPEL)
    if (!mono) poligono(l, [cima, [mx, my], der], PAPEL_SOMBRA)
  }

  if (!mono) disco(l, cx, cy + r * 0.04, rBocin * 1.16, hex('#000000', 0.4))
  if (!mono) disco(l, cx, cy, rBocin * 0.62, HUECO)

  anillo(l, cx, cy, rBocin, rBocin * 0.62, (x, y) => {
    if (mono) return solido
    const t = Math.max(0, Math.min(1, (x - (cx - rBocin) + (y - (cy - rBocin))) / (rBocin * 3.1)))
    return [
      METAL_BRILLO[0] + (METAL_OSCURO[0] - METAL_BRILLO[0]) * t,
      METAL_BRILLO[1] + (METAL_OSCURO[1] - METAL_BRILLO[1]) * t,
      METAL_BRILLO[2] + (METAL_OSCURO[2] - METAL_BRILLO[2]) * t,
      1,
    ]
  })

  // El estallido: lo más brillante del icono, donde está el gancho del juego.
  if (!mono) {
    const ang = -Math.PI / 4
    const ex = cx + Math.cos(ang) * rMechas
    const ey = cy + Math.sin(ang) * rMechas
    const e = r * 0.46

    halo(l, ex, ey, e * 2.1, hex('#FFD166', 0.85))

    const puntas: [number, number][] = []
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const largo = i % 2 === 0 ? e : e * 0.44
      puntas.push([ex + Math.cos(a) * largo, ey + Math.sin(a) * largo])
    }
    poligono(l, puntas, LUZ)
    disco(l, ex, ey, e * 0.42, hex('#FFF8E7'))
    disco(l, ex, ey, e * 0.2, BLANCO)
  }
}

function fondo(l: Lienzo, conHalo = true) {
  degradadoVertical(l, NOCHE_ALTA, NOCHE_BAJA)
  if (conHalo) halo(l, l.ancho / 2, l.alto * 0.52, l.ancho * 0.58, hex('#FFD166', 0.3))
}

function escribir(nombre: string, l: Lienzo) {
  const ruta = join(SALIDA, nombre)
  writeFileSync(ruta, aPng(l))
  console.log(`  ${nombre}  ${l.ancho}x${l.alto}`)
}

mkdirSync(SALIDA, { recursive: true })
console.log('\nGenerando iconos:')

{
  const l = lienzo(1024, 1024)
  fondo(l)
  // Corrido apenas: el estallido pesa arriba a la derecha y desbalancea el cuadro.
  emblema(l, 496, 524, 340)
  escribir('icon.png', l)
}

{
  // Android recorta el adaptive icon: el emblema va dentro del 66% central o se come
  // los bordes en los lanzadores que usan máscaras redondas.
  const l = lienzo(1024, 1024)
  emblema(l, 496, 524, 232)
  escribir('android-icon-foreground.png', l)
}

{
  const l = lienzo(1024, 1024)
  fondo(l)
  escribir('android-icon-background.png', l)
}

{
  // Monocromo: Android lo tiñe con el color del sistema, así que va plano.
  const l = lienzo(1024, 1024)
  emblema(l, 496, 524, 232, true)
  escribir('android-icon-monochrome.png', l)
}

{
  const l = lienzo(512, 512)
  emblema(l, 248, 262, 185)
  escribir('splash-icon.png', l)
}

{
  const l = lienzo(64, 64)
  fondo(l, false)
  emblema(l, 31, 33, 21)
  escribir('favicon.png', l)
}

{
  // Prueba de legibilidad: el icono como se ve de verdad en el cajón de apps.
  const l = lienzo(48, 48)
  fondo(l)
  emblema(l, 23, 25, 16)
  escribir('icono-prueba-48.png', l)
}

console.log('')
