import type { AudioPlayer } from 'expo-audio'

/**
 * Efectos de sonido del juego.
 *
 * Cada sonido tiene varias instancias porque en un juego se solapan: el tejo cae,
 * revienta la mecha y todavía suena la cola de la anterior. Con un solo reproductor
 * por sonido, cada disparo cortaría el anterior y todo sonaría entrecortado.
 */

export type Sonido = 'arcilla' | 'explosion' | 'metal' | 'vuelo' | 'toque'

const FUENTES: Record<Sonido, number> = {
  arcilla: require('../../assets/sonidos/arcilla.wav'),
  explosion: require('../../assets/sonidos/explosion.wav'),
  metal: require('../../assets/sonidos/metal.wav'),
  vuelo: require('../../assets/sonidos/vuelo.wav'),
  toque: require('../../assets/sonidos/toque.wav'),
}

/** Mezcla final. La explosión manda; el vuelo casi no se nota, y así debe ser. */
const VOLUMEN: Record<Sonido, number> = {
  arcilla: 0.85,
  explosion: 1,
  metal: 0.7,
  vuelo: 0.35,
  toque: 0.5,
}

const INSTANCIAS: Record<Sonido, number> = {
  arcilla: 3,
  explosion: 2,
  metal: 2,
  vuelo: 2,
  toque: 2,
}

type Pool = { reproductores: AudioPlayer[]; siguiente: number }

type ModuloAudio = {
  createAudioPlayer: (fuente: number) => AudioPlayer
  setAudioModeAsync: (modo: Record<string, boolean>) => Promise<void>
}

let pools: Record<Sonido, Pool> | null = null
let modulo: ModuloAudio | null | undefined
/**
 * Cuántas pantallas están usando el audio.
 *
 * `pools` es estado de módulo compartido entre el menú y el juego. Antes el juego lo
 * destruía en su cleanup y el menú lo recreaba al enfocarse, así que quedar con
 * sonido o mudo dependía del orden entre el focus de la navegación y el desmontaje —
 * orden que este código no controla. Además cada ida y vuelta recreaba once
 * reproductores nativos y volvía a decodificar los cinco WAV.
 */
let referencias = 0

/**
 * expo-audio se carga a mano y tarde, no con un import normal arriba del archivo.
 *
 * Es un módulo nativo: en un development build que no lo tenga compilado, el import
 * revienta al evaluarse y se lleva puesta la pantalla entera antes de que corra una
 * sola línea de este archivo. Un try/catch adentro de la función no alcanza, porque
 * para entonces el módulo ya falló. Así el juego arranca mudo en vez de no arrancar.
 */
function cargarModulo(): ModuloAudio | null {
  if (modulo !== undefined) return modulo
  try {
    modulo = require('expo-audio') as ModuloAudio
  } catch {
    modulo = null
    console.warn('[tejo] expo-audio no está en este build: el juego corre sin sonido')
  }
  return modulo
}

export function iniciarAudio(): void {
  referencias++
  if (pools) return

  const audio = cargarModulo()
  if (!audio) return

  try {
    // En iOS, sin esto el juego queda mudo con el interruptor de silencio puesto.
    audio.setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => {})

    const creados = {} as Record<Sonido, Pool>
    for (const nombre of Object.keys(FUENTES) as Sonido[]) {
      const reproductores: AudioPlayer[] = []
      for (let i = 0; i < INSTANCIAS[nombre]; i++) {
        const p = audio.createAudioPlayer(FUENTES[nombre])
        p.volume = VOLUMEN[nombre]
        reproductores.push(p)
      }
      creados[nombre] = { reproductores, siguiente: 0 }
    }
    pools = creados
  } catch (e) {
    pools = null
    console.warn('[tejo] audio no disponible, el juego corre sin sonido', e)
  }
}

export function reproducir(nombre: Sonido, volumen?: number): void {
  const pool = pools?.[nombre]
  if (!pool) return

  const p = pool.reproductores[pool.siguiente]
  pool.siguiente = (pool.siguiente + 1) % pool.reproductores.length

  try {
    p.volume = volumen ?? VOLUMEN[nombre]
    p.seekTo(0)
    p.play()
  } catch {
    // Que falle un efecto no puede tumbar la partida.
  }
}

export function liberarAudio(): void {
  referencias = Math.max(0, referencias - 1)
  // Mientras otra pantalla lo siga usando, no se destruye nada.
  if (referencias > 0 || !pools) return
  for (const pool of Object.values(pools)) {
    for (const p of pool.reproductores) {
      try {
        p.remove()
      } catch {
        // Ya liberado.
      }
    }
  }
  pools = null
}
