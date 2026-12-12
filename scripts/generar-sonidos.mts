/**
 * Sintetiza los efectos de sonido del juego y los escribe como WAV.
 *
 *   npm run sonidos
 *
 * Se generan en vez de descargarse por la misma razón por la que el arte se dibuja
 * con paths: cero licencias de terceros, cero assets que mantener, y control total
 * del carácter de cada golpe. Si un sonido no convence, se cambia un número acá.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const FS = 44100
const SALIDA = 'assets/sonidos'

// --- utilidades de síntesis ---

function buffer(segundos: number): Float32Array {
  return new Float32Array(Math.floor(FS * segundos))
}

/** Ruido blanco determinista: el mismo comando produce siempre el mismo archivo. */
function ruido(semilla: number) {
  let a = semilla >>> 0
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0
    return (a / 2147483648) - 1
  }
}

function pasoBajo(x: Float32Array, corte: number | ((t: number) => number)): Float32Array {
  const y = new Float32Array(x.length)
  let prev = 0
  for (let i = 0; i < x.length; i++) {
    const fc = typeof corte === 'number' ? corte : corte(i / FS)
    const a = 1 - Math.exp((-2 * Math.PI * Math.max(20, fc)) / FS)
    prev += a * (x[i] - prev)
    y[i] = prev
  }
  return y
}

/**
 * Un solo polo cae 6 dB por octava: contra ruido blanco eso deja pasar demasiado
 * agudo y el resultado sisea. Encadenando etapas la pendiente se endurece.
 */
function pasoBajoN(x: Float32Array, corte: number | ((t: number) => number), etapas: number): Float32Array {
  let y = x
  for (let i = 0; i < etapas; i++) y = pasoBajo(y, corte)
  return y
}

function pasoAlto(x: Float32Array, corte: number): Float32Array {
  const bajo = pasoBajo(x, corte)
  const y = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) y[i] = x[i] - bajo[i]
  return y
}

/** Caída exponencial: `caida` alto es un golpe seco, bajo es una cola larga. */
function decaimiento(t: number, caida: number): number {
  return Math.exp(-t * caida)
}

function mezclar(destino: Float32Array, fuente: Float32Array, ganancia: number) {
  for (let i = 0; i < destino.length && i < fuente.length; i++) destino[i] += fuente[i] * ganancia
}

/** Normaliza al pico y suaviza con tanh para que nada crispe al saturar. */
function normalizar(x: Float32Array, objetivo = 0.9): Float32Array {
  let pico = 0
  for (const v of x) pico = Math.max(pico, Math.abs(v))
  if (pico === 0) return x
  const g = objetivo / pico
  const y = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) y[i] = Math.tanh(x[i] * g * 1.15)
  return y
}

/** Rampa de entrada y salida: sin esto, cada sonido arranca con un chasquido. */
function bordes(x: Float32Array, ms = 4): Float32Array {
  const n = Math.floor((FS * ms) / 1000)
  for (let i = 0; i < n && i < x.length; i++) {
    x[i] *= i / n
    x[x.length - 1 - i] *= i / n
  }
  return x
}

function escribirWav(nombre: string, muestras: Float32Array) {
  const datos = Buffer.alloc(muestras.length * 2)
  for (let i = 0; i < muestras.length; i++) {
    const v = Math.max(-1, Math.min(1, muestras[i]))
    datos.writeInt16LE(Math.round(v * 32767), i * 2)
  }

  const cabecera = Buffer.alloc(44)
  cabecera.write('RIFF', 0)
  cabecera.writeUInt32LE(36 + datos.length, 4)
  cabecera.write('WAVE', 8)
  cabecera.write('fmt ', 12)
  cabecera.writeUInt32LE(16, 16)
  cabecera.writeUInt16LE(1, 20)
  cabecera.writeUInt16LE(1, 22)
  cabecera.writeUInt32LE(FS, 24)
  cabecera.writeUInt32LE(FS * 2, 28)
  cabecera.writeUInt16LE(2, 32)
  cabecera.writeUInt16LE(16, 34)
  cabecera.write('data', 36)
  cabecera.writeUInt32LE(datos.length, 40)

  const ruta = join(SALIDA, `${nombre}.wav`)
  writeFileSync(ruta, Buffer.concat([cabecera, datos]))
  const kb = (cabecera.length + datos.length) / 1024
  console.log(`  ${nombre}.wav  ${muestras.length / FS}s  ${kb.toFixed(0)} KB`)
}

// --- los sonidos ---

/** Golpe seco del tejo entrando en arcilla húmeda: grave, corto, sin brillo. */
function arcilla(): Float32Array {
  const dur = 0.28
  const out = buffer(dur)
  const r = ruido(11)

  const cuerpo = buffer(dur)
  for (let i = 0; i < cuerpo.length; i++) {
    const t = i / FS
    cuerpo[i] = Math.sin(2 * Math.PI * 68 * t) * decaimiento(t, 26)
  }

  const golpe = buffer(dur)
  for (let i = 0; i < golpe.length; i++) golpe[i] = r()
  const golpeFiltrado = pasoBajo(golpe, (t) => 900 - t * 2200)
  for (let i = 0; i < golpeFiltrado.length; i++) {
    golpeFiltrado[i] *= decaimiento(i / FS, 34)
  }

  mezclar(out, cuerpo, 0.85)
  mezclar(out, golpeFiltrado, 0.7)
  return bordes(normalizar(out))
}

/** La mecha: crack seco, cuerpo que se abre y un sub que le da peso. */
function explosion(): Float32Array {
  const dur = 1.3
  const out = buffer(dur)
  const r = ruido(29)

  const crudo = buffer(dur)
  for (let i = 0; i < crudo.length; i++) crudo[i] = r()

  // Crack: la primera milésima, brillante, es lo que hace que suene a pólvora.
  const crack = pasoAlto(crudo, 2600)
  for (let i = 0; i < crack.length; i++) crack[i] *= decaimiento(i / FS, 78)

  // Cuerpo: el filtro se cierra con el tiempo, como se apaga una detonación real.
  const cuerpo = pasoBajoN(crudo, (t) => 4600 * Math.exp(-t * 2.4) + 340, 2)
  for (let i = 0; i < cuerpo.length; i++) cuerpo[i] *= decaimiento(i / FS, 6.5)

  const sub = buffer(dur)
  for (let i = 0; i < sub.length; i++) {
    const t = i / FS
    // El barrido descendente es lo que se siente en el pecho.
    sub[i] = Math.sin(2 * Math.PI * (58 - t * 22) * t) * decaimiento(t, 9)
  }

  mezclar(out, crack, 1.05)
  mezclar(out, cuerpo, 0.9)
  mezclar(out, sub, 0.62)
  return bordes(normalizar(out))
}

/** Metal: el tejo pegando en el aro del bocín. Inarmónico, con cola. */
function metal(): Float32Array {
  const dur = 0.9
  const out = buffer(dur)
  const parciales = [
    { f: 523, g: 1, d: 7 },
    { f: 1417, g: 0.55, d: 9 },
    { f: 2683, g: 0.3, d: 12 },
    { f: 4310, g: 0.16, d: 16 },
  ]
  for (let i = 0; i < out.length; i++) {
    const t = i / FS
    let v = 0
    for (const p of parciales) v += Math.sin(2 * Math.PI * p.f * t) * p.g * decaimiento(t, p.d)
    out[i] = v
  }
  return bordes(normalizar(out, 0.75))
}

/** Zumbido del tejo en el aire: sube y baja con el arco. */
function vuelo(): Float32Array {
  const dur = 0.5
  const out = buffer(dur)
  const r = ruido(47)
  const crudo = buffer(dur)
  for (let i = 0; i < crudo.length; i++) crudo[i] = r()

  const banda = pasoBajoN(pasoAlto(crudo, 260), (t) => 620 + Math.sin((t / dur) * Math.PI) * 680, 3)
  for (let i = 0; i < banda.length; i++) {
    const t = i / FS
    // Campana: entra y sale, no arranca de golpe.
    banda[i] *= Math.sin((t / dur) * Math.PI) ** 1.6
  }
  mezclar(out, banda, 1)
  return bordes(normalizar(out, 0.5), 10)
}

/** Toque de interfaz. Corto y sin cola: no debe llamar la atención. */
function toque(): Float32Array {
  const dur = 0.07
  const out = buffer(dur)
  for (let i = 0; i < out.length; i++) {
    const t = i / FS
    out[i] = Math.sin(2 * Math.PI * 1180 * t) * decaimiento(t, 70)
  }
  return bordes(normalizar(out, 0.42), 2)
}

mkdirSync(SALIDA, { recursive: true })
console.log('\nGenerando sonidos:')
escribirWav('arcilla', arcilla())
escribirWav('explosion', explosion())
escribirWav('metal', metal())
escribirWav('vuelo', vuelo())
escribirWav('toque', toque())
console.log('')
