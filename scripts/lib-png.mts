/**
 * Rasterizador mínimo y escritor de PNG. Existe para que los iconos del juego se
 * generen con un comando en vez de mantenerse a mano en un editor: si hay que
 * cambiar un color o mover una forma, se toca un número y se vuelven a generar
 * los cinco tamaños coherentes entre sí.
 */
import { deflateSync } from 'node:zlib'

export type Lienzo = {
  ancho: number
  alto: number
  datos: Float32Array // RGBA en 0..1, premultiplicado no
}

export function lienzo(ancho: number, alto: number): Lienzo {
  return { ancho, alto, datos: new Float32Array(ancho * alto * 4) }
}

export type Color = [number, number, number, number]

export function hex(s: string, alfa = 1): Color {
  const n = parseInt(s.replace('#', ''), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alfa]
}

function mezclar(l: Lienzo, i: number, c: Color, cobertura: number) {
  const a = c[3] * cobertura
  if (a <= 0) return
  const d = l.datos
  const fondoA = d[i + 3]
  const nuevaA = a + fondoA * (1 - a)
  if (nuevaA <= 0) return
  for (let k = 0; k < 3; k++) {
    d[i + k] = (c[k] * a + d[i + k] * fondoA * (1 - a)) / nuevaA
  }
  d[i + 3] = nuevaA
}

/** Muestreo 3x3 por píxel: sin esto los bordes curvos se ven dentados a 48 px. */
const SUB = 3

function pintar(l: Lienzo, dentro: (x: number, y: number) => boolean, color: (x: number, y: number) => Color) {
  for (let py = 0; py < l.alto; py++) {
    for (let px = 0; px < l.ancho; px++) {
      let cuenta = 0
      for (let sy = 0; sy < SUB; sy++) {
        for (let sx = 0; sx < SUB; sx++) {
          const x = px + (sx + 0.5) / SUB
          const y = py + (sy + 0.5) / SUB
          if (dentro(x, y)) cuenta++
        }
      }
      if (cuenta === 0) continue
      const i = (py * l.ancho + px) * 4
      mezclar(l, i, color(px + 0.5, py + 0.5), cuenta / (SUB * SUB))
    }
  }
}

export function rellenar(l: Lienzo, c: Color) {
  pintar(l, () => true, () => c)
}

export function disco(l: Lienzo, cx: number, cy: number, r: number, c: Color | ((x: number, y: number) => Color)) {
  const color = typeof c === 'function' ? c : () => c
  pintar(l, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, color)
}

export function anillo(l: Lienzo, cx: number, cy: number, rExt: number, rInt: number, c: Color | ((x: number, y: number) => Color)) {
  const color = typeof c === 'function' ? c : () => c
  pintar(
    l,
    (x, y) => {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2
      return d2 <= rExt * rExt && d2 >= rInt * rInt
    },
    color,
  )
}

export function poligono(l: Lienzo, puntos: [number, number][], c: Color) {
  pintar(
    l,
    (x, y) => {
      let dentro = false
      for (let i = 0, j = puntos.length - 1; i < puntos.length; j = i++) {
        const [xi, yi] = puntos[i]
        const [xj, yj] = puntos[j]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro
      }
      return dentro
    },
    () => c,
  )
}

/** Degradado radial suave, para el halo de luz sobre la cancha. */
export function halo(l: Lienzo, cx: number, cy: number, r: number, c: Color) {
  pintar(
    l,
    (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r,
    (x, y) => {
      const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / r
      const caida = Math.max(0, 1 - d) ** 2
      return [c[0], c[1], c[2], c[3] * caida]
    },
  )
}

export function degradadoVertical(l: Lienzo, arriba: Color, abajo: Color) {
  pintar(
    l,
    () => true,
    (_x, y) => {
      const t = y / l.alto
      return [
        arriba[0] + (abajo[0] - arriba[0]) * t,
        arriba[1] + (abajo[1] - arriba[1]) * t,
        arriba[2] + (abajo[2] - arriba[2]) * t,
        1,
      ]
    },
  )
}

// --- PNG ---

const TABLA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const b of buf) c = TABLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function trozo(tipo: string, datos: Buffer): Buffer {
  const largo = Buffer.alloc(4)
  largo.writeUInt32BE(datos.length)
  const cuerpo = Buffer.concat([Buffer.from(tipo, 'ascii'), datos])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(cuerpo))
  return Buffer.concat([largo, cuerpo, crc])
}

export function aPng(l: Lienzo): Buffer {
  const crudo = Buffer.alloc(l.alto * (1 + l.ancho * 4))
  let p = 0
  for (let y = 0; y < l.alto; y++) {
    crudo[p++] = 0 // filtro None
    for (let x = 0; x < l.ancho; x++) {
      const i = (y * l.ancho + x) * 4
      for (let k = 0; k < 4; k++) {
        crudo[p++] = Math.max(0, Math.min(255, Math.round(l.datos[i + k] * 255)))
      }
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(l.ancho, 0)
  ihdr.writeUInt32BE(l.alto, 4)
  ihdr[8] = 8 // bits por canal
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo('IHDR', ihdr),
    trozo('IDAT', deflateSync(crudo, { level: 9 })),
    trozo('IEND', Buffer.alloc(0)),
  ])
}
